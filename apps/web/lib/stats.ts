import { timingSafeEqual } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { pageviewDaily, user } from './sync/schema';

/**
 * Usage numbers, privacy-light: daily pageview counts per path group plus signup counts.
 *
 * Nothing identifying is stored. No IP, no cookie, no user agent, no referrer. A view is
 * one increment on (day, path group). Bots that run JavaScript are counted, and ad
 * blockers that stop the beacon undercount. Treat the numbers as a trend, not a census.
 */

export const STATS_TOKEN_ENV = 'STATS_TOKEN';

export const PATH_GROUPS = ['/', '/lowongan', '/editor', 'other'] as const;
export type PathGroup = (typeof PATH_GROUPS)[number];

/**
 * Maps a raw path to its group, or `null` when the path is not acceptable at all.
 * Query strings are stripped first, so `/editor?id=...` never stores a CV id.
 * Unknown but well-formed paths land in `other`; malformed input is rejected.
 */
export function pathGroup(raw: unknown): PathGroup | null {
  if (typeof raw !== 'string') return null;
  const path = raw.split(/[?#]/)[0];
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (path.length > 200 || /[\s\\]/.test(path)) return null;
  if (path === '/') return '/';
  if (path === '/lowongan' || path.startsWith('/lowongan/')) return '/lowongan';
  if (path === '/editor' || path.startsWith('/editor/')) return '/editor';
  return 'other';
}

/** Calendar day (YYYY-MM-DD) in Asia/Jakarta, where the audience lives. */
export function jakartaDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Day string `days` before the given YYYY-MM-DD day. Pure calendar math, UTC anchored. */
export function dayMinus(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

const CREATE_TABLE = sql`
  CREATE TABLE IF NOT EXISTS pageview_daily (
    day date NOT NULL,
    path_group text NOT NULL,
    views integer NOT NULL DEFAULT 0,
    PRIMARY KEY (day, path_group)
  )
`;

const globalForStats = globalThis as unknown as {
  gencvStatsTable?: Promise<void>;
};

/** Creates the counter table once per process. Migration 0003 does the same by hand. */
export function ensureStatsTable(db: Database): Promise<void> {
  if (!globalForStats.gencvStatsTable) {
    globalForStats.gencvStatsTable = db.execute(CREATE_TABLE).then(
      () => undefined,
      (error) => {
        globalForStats.gencvStatsTable = undefined;
        throw error;
      },
    );
  }
  return globalForStats.gencvStatsTable;
}

/** Counts one view. Returns false when the path is rejected. */
export async function recordView(
  db: Database,
  rawPath: unknown,
  now = new Date(),
): Promise<boolean> {
  const group = pathGroup(rawPath);
  if (!group) return false;
  await ensureStatsTable(db);
  await db
    .insert(pageviewDaily)
    .values({ day: jakartaDay(now), pathGroup: group, views: 1 })
    .onConflictDoUpdate({
      target: [pageviewDaily.day, pageviewDaily.pathGroup],
      set: { views: sql`${pageviewDaily.views} + 1` },
    });
  return true;
}

export interface UsageStats {
  pageviews: Record<
    'today' | 'last7Days' | 'last30Days',
    Record<PathGroup, number>
  >;
  users: { total: number; last7Days: number; last30Days: number };
}

const emptyGroups = (): Record<PathGroup, number> => ({
  '/': 0,
  '/lowongan': 0,
  '/editor': 0,
  other: 0,
});

export async function readStats(
  db: Database,
  now = new Date(),
): Promise<UsageStats> {
  await ensureStatsTable(db);
  const today = jakartaDay(now);
  const since7 = dayMinus(today, 6);
  const since30 = dayMinus(today, 29);

  const rows = await db
    .select({
      pathGroup: pageviewDaily.pathGroup,
      today: sql<number>`coalesce(sum(${pageviewDaily.views}) filter (where ${pageviewDaily.day} = ${today}), 0)::int`,
      last7Days: sql<number>`coalesce(sum(${pageviewDaily.views}) filter (where ${pageviewDaily.day} >= ${since7}), 0)::int`,
      last30Days: sql<number>`coalesce(sum(${pageviewDaily.views})::int, 0)`,
    })
    .from(pageviewDaily)
    .where(sql`${pageviewDaily.day} >= ${since30}`)
    .groupBy(pageviewDaily.pathGroup);

  const pageviews: UsageStats['pageviews'] = {
    today: emptyGroups(),
    last7Days: emptyGroups(),
    last30Days: emptyGroups(),
  };
  for (const row of rows) {
    if (!(PATH_GROUPS as readonly string[]).includes(row.pathGroup)) continue;
    const group = row.pathGroup as PathGroup;
    pageviews.today[group] = row.today;
    pageviews.last7Days[group] = row.last7Days;
    pageviews.last30Days[group] = row.last30Days;
  }

  const cutoff7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const cutoff30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      last7Days: sql<number>`count(*) filter (where ${user.createdAt} >= ${cutoff7})::int`,
      last30Days: sql<number>`count(*) filter (where ${user.createdAt} >= ${cutoff30})::int`,
    })
    .from(user);

  return {
    pageviews,
    users: counts ?? { total: 0, last7Days: 0, last30Days: 0 },
  };
}

/**
 * True only when STATS_TOKEN is set and the Authorization header carries it as Bearer.
 * Unset token means the stats endpoint does not exist, so the route answers 404 either way.
 */
export function isStatsAuthorized(
  authorization: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const token = env[STATS_TOKEN_ENV]?.trim();
  if (!token || !authorization) return false;
  const presented = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  const a = Buffer.from(presented);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
