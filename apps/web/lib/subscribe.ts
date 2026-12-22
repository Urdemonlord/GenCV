import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { isIP } from 'node:net';
import { and, eq, isNull, ne, or, sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { subscribers } from './sync/schema';
import {
  JOBS_DIGEST_TEMPLATE_ID,
  SUBSCRIBE_CONFIRM_TEMPLATE_ID,
  sendIrisEmail,
} from './sync/email';

/**
 * New-jobs digest by email, weekly or daily, double opt-in.
 *
 * A subscribe request always answers the same way, whether the address is new, pending,
 * confirmed, or invalid mail delivery is down. Only a confirmed address receives the
 * digest. Tokens are random, only their SHA-256 hashes are stored, and every digest
 * mints a fresh unsubscribe token, so an old digest link stops working once a newer
 * digest is sent. The digest link opens /kabar with the newest jobs and a
 * berhenti berlangganan button carrying the same token.
 *
 * IRIS templates carry exactly one action URL. The confirm email points at the confirm
 * endpoint. The digest points at /kabar, which lists the newest jobs and
 * carries a "berhenti berlangganan" button with the same token. It never
 * unsubscribes on GET, because mail scanners prefetch links.
 */

export type SubscriberStatus = 'pending' | 'confirmed' | 'unsubscribed';

/** Frekuensi kabar. Baris lama tanpa kolom ini berarti mingguan. */
export type DigestFrequency = 'weekly' | 'daily';

export interface Subscriber {
  id: string;
  email: string;
  status: SubscriberStatus;
  confirmTokenHash: string | null;
  confirmTokenExpiresAt: Date | null;
  unsubscribeTokenHash: string | null;
  /**
   * Periode digest terakhir terkirim: minggu ISO (2026-W51) untuk mingguan,
   * tanggal Jakarta (2026-12-23) untuk harian. Nama kolom lama dipertahankan
   * supaya data lama tetap terbaca.
   */
  lastDigestWeek: string | null;
  keywords: string | null;
  pendingKeywords: string | null;
  frequency: DigestFrequency;
  pendingFrequency: DigestFrequency | null;
  /** Kota alert, huruf kecil. Null berarti semua kota. */
  city: string | null;
  pendingCity: string | null;
  lastConfirmSentAt: Date | null;
  createdAt: Date;
  confirmedAt: Date | null;
}

export interface SubscriberStore {
  findByEmail(email: string): Promise<Subscriber | null>;
  findByConfirmTokenHash(hash: string): Promise<Subscriber | null>;
  findByUnsubscribeTokenHash(hash: string): Promise<Subscriber | null>;
  insert(subscriber: Subscriber): Promise<void>;
  update(id: string, patch: Partial<Subscriber>): Promise<void>;
  /** Confirmed rows of `frequency` not yet sent `period`, oldest first, capped. */
  listConfirmed(
    limit: number,
    period: string,
    frequency: DigestFrequency,
  ): Promise<Subscriber[]>;
  /** Confirmed rows of `frequency` already sent `period`, for the skipped count. */
  countDigestSent(period: string, frequency: DigestFrequency): Promise<number>;
  /**
   * Atomically claims one row for `period`: sets the unsubscribe token hash and
   * period marker only when the row is confirmed, has `frequency`, and was not
   * yet sent `period`. False when a concurrent run claimed it first.
   */
  claimDigest(
    id: string,
    period: string,
    unsubscribeTokenHash: string,
    frequency: DigestFrequency,
  ): Promise<boolean>;
}

export type SendTemplate = (input: {
  templateId: string;
  email: string;
  url: string;
  idempotencyKey?: string;
  label: string;
  bodyText?: string;
}) => Promise<boolean>;

export interface DigestJob {
  title: string;
  company: string;
  description: string;
  location?: string;
  /** Tautan detail di situs ini, atau tautan sumber bila slug tidak ada. */
  url: string;
}

/** Daftar lowongan cocok kata kunci untuk badan email, maks 10 baris. */
export function digestBodyText(
  jobs: DigestJob[],
  keywords: string | null,
  city: string | null = null,
): string {
  const matched = jobs
    .filter((job) => jobMatchesKeywords(job, keywords))
    .filter((job) => jobMatchesCity(job.location ?? '', city))
    .slice(0, 10);
  if (matched.length === 0) {
    return 'Belum ada lowongan baru yang cocok kali ini. Daftar lengkap tetap bisa dibuka dari tautan di bawah.';
  }
  const lines: string[] = [];
  let length = 0;
  for (const job of matched) {
    const line = `- ${job.title} di ${job.company}\n  ${job.url}`;
    if (length + line.length > 5500) {
      if (lines.length === 0) lines.push(line.slice(0, 5500));
      break;
    }
    lines.push(line);
    length += line.length + 1;
  }
  return lines.join('\n');
}

const defaultSend: SendTemplate = (input) => sendIrisEmail(input);

/** Pragmatic address check: one @, a dotted domain, no spaces, sane length. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

/**
 * Kata kunci alert: maks 5, huruf kecil, dipisah koma.
 * Kosong berarti semua lowongan baru, perilaku lama.
 */
export function normalizeKeywords(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const words = [
    ...new Set(
      raw
        .split(',')
        .map((w) => w.trim().toLowerCase())
        .filter((w) => w.length >= 2 && w.length <= 40),
    ),
  ].slice(0, 5);
  return words.length ? words.join(',') : null;
}

/** Lowongan cocok bila satu kata kunci ada di judul, perusahaan, atau isi. */
export function jobMatchesKeywords(
  job: { title: string; company: string; description: string },
  keywords: string | null,
): boolean {
  if (!keywords) return true;
  const haystack =
    `${job.title} ${job.company} ${job.description}`.toLowerCase();
  return keywords.split(',').some((word) => haystack.includes(word));
}

/** Frekuensi dari form atau endpoint. Nilai lain berarti tidak disebutkan. */
export function normalizeFrequency(raw: unknown): DigestFrequency | null {
  if (raw === 'daily' || raw === 'harian') return 'daily';
  if (raw === 'weekly' || raw === 'mingguan') return 'weekly';
  return null;
}

/** Kota alert: satu nama kota, huruf kecil. Kosong berarti semua kota. */
export function normalizeCity(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const city = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (city.length < 2 || city.length > 60) return null;
  if (!/^[a-zà-ÿ .'-]+$/.test(city)) return null;
  return city;
}

/** Lowongan cocok kota bila lokasinya menyebut kota itu. Tanpa kota, semua cocok. */
export function jobMatchesCity(location: string, city: string | null): boolean {
  if (!city) return true;
  return location.toLowerCase().includes(city);
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** First syntactically valid IP in the proxy header chain, else 'unknown'. */
export function clientIp(headers: Headers): string {
  const candidates = [
    headers.get('cf-connecting-ip'),
    headers.get('x-forwarded-for')?.split(',')[0],
    headers.get('x-real-ip'),
  ];
  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (ip && isIP(ip)) return ip;
  }
  return 'unknown';
}

function tokenMatches(token: string, hash: string | null): boolean {
  if (!hash) return false;
  const a = Buffer.from(hashToken(token));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tanggal Asia/Jakarta, e.g. 2026-12-23. Kunci idempotensi digest harian. */
export function jakartaDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** ISO week key in Asia/Jakarta, e.g. 2026-W51. Kunci idempotensi digest mingguan. */
export function jakartaIsoWeek(now: Date): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const date = new Date(`${day}T00:00:00Z`);
  // ISO week: shift to the Thursday of the same week, week 1 holds the first Thursday.
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week =
    1 + Math.round((date.getTime() - firstThursday.getTime()) / 604_800_000);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

/** Minimum gap between confirm emails to one address. */
export const CONFIRM_COOLDOWN_MS = 10 * 60_000;

/** Confirm links die after 48 hours. Resubscribe mints a fresh one. */
export const CONFIRM_TOKEN_TTL_MS = 48 * 60 * 60_000;

export interface SubscribeDeps {
  store: SubscriberStore;
  /** Lowongan terbaru untuk badan email digest. Kosong berarti tanpa daftar. */
  digestJobs?: DigestJob[];
  /** Public origin, no trailing slash, e.g. https://ayokerja.meowlabs.id */
  origin: string;
  send?: SendTemplate;
  now?: Date;
  /** Frekuensi digest yang dikirim sendDigest. Default mingguan. */
  frequency?: DigestFrequency;
}

export interface SubscribeOptions {
  frequency?: unknown;
  city?: unknown;
}

/**
 * Creates or resets a pending subscription and sends the confirm email.
 * Returns nothing distinguishable: callers answer one generic response for every case,
 * including an already-confirmed address (no confirm email is resent then).
 */
export async function requestSubscribe(
  rawEmail: unknown,
  deps: SubscribeDeps,
  rawKeywords?: unknown,
  options: SubscribeOptions = {},
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email) return;
  const now = deps.now ?? new Date();
  const send = deps.send ?? defaultSend;

  const keywords = normalizeKeywords(rawKeywords);
  const frequency = normalizeFrequency(options.frequency);
  const city = normalizeCity(options.city);
  const existing = await deps.store.findByEmail(email);
  if (existing?.status === 'confirmed') {
    // Preferensi baru butuh bukti kepemilikan: simpan sebagai pending dan
    // kirim email konfirmasi. Preferensi lama tetap berlaku sampai klik.
    // Field yang tidak disebutkan tidak berubah, supaya pemanggil lama
    // yang hanya mengirim email tidak menghapus pilihan pengguna.
    const desiredKeywords =
      typeof rawKeywords === 'string' &&
      (rawKeywords.trim() === '' || keywords !== null)
        ? keywords
        : existing.keywords;
    const desiredFrequency = frequency ?? existing.frequency ?? 'weekly';
    const desiredCity = typeof options.city === 'string' ? city : existing.city;
    if (
      desiredKeywords === existing.keywords &&
      desiredFrequency === (existing.frequency ?? 'weekly') &&
      desiredCity === existing.city
    ) {
      return;
    }
    if (
      existing.lastConfirmSentAt &&
      now.getTime() - existing.lastConfirmSentAt.getTime() < CONFIRM_COOLDOWN_MS
    ) {
      return;
    }
    const token = newToken();
    await deps.store.update(existing.id, {
      pendingKeywords: desiredKeywords ?? '',
      pendingFrequency: desiredFrequency,
      pendingCity: desiredCity ?? '',
      confirmTokenHash: hashToken(token),
      confirmTokenExpiresAt: new Date(now.getTime() + CONFIRM_TOKEN_TTL_MS),
      lastConfirmSentAt: now,
    });
    const sent = await send({
      templateId: SUBSCRIBE_CONFIRM_TEMPLATE_ID,
      email,
      url: `${deps.origin}/api/subscribe/confirm?token=${token}`,
      label: 'konfirmasi preferensi kabar',
    });
    if (!sent) {
      console.error(
        'Email konfirmasi preferensi kabar gagal dikirim lewat IRIS.',
      );
    }
    return;
  }
  // Per-email cooldown: at most one confirm email per address per window, whoever
  // asks. The earlier link stays valid, and the caller still answers generically.
  if (
    existing?.lastConfirmSentAt &&
    now.getTime() - existing.lastConfirmSentAt.getTime() < CONFIRM_COOLDOWN_MS
  ) {
    return;
  }

  const token = newToken();
  const prefs = {
    keywords,
    pendingKeywords: null,
    frequency: frequency ?? ('weekly' as DigestFrequency),
    pendingFrequency: null,
    city,
    pendingCity: null,
  };
  if (existing) {
    await deps.store.update(existing.id, {
      status: 'pending',
      confirmTokenHash: hashToken(token),
      confirmTokenExpiresAt: new Date(now.getTime() + CONFIRM_TOKEN_TTL_MS),
      // Resubscribe revokes the old unsubscribe link.
      unsubscribeTokenHash: null,
      ...prefs,
      lastConfirmSentAt: now,
      confirmedAt: null,
    });
  } else {
    await deps.store.insert({
      id: randomUUID(),
      email,
      status: 'pending',
      confirmTokenHash: hashToken(token),
      confirmTokenExpiresAt: new Date(now.getTime() + CONFIRM_TOKEN_TTL_MS),
      unsubscribeTokenHash: null,
      lastDigestWeek: null,
      ...prefs,
      lastConfirmSentAt: now,
      createdAt: now,
      confirmedAt: null,
    });
  }

  const sent = await send({
    templateId: SUBSCRIBE_CONFIRM_TEMPLATE_ID,
    email,
    url: `${deps.origin}/api/subscribe/confirm?token=${token}`,
    label: 'konfirmasi langganan',
  });
  if (!sent) {
    // Ops signal only. No address, no token, and the caller response stays uniform.
    console.error('Email konfirmasi langganan gagal dikirim lewat IRIS.');
  }
}

/** Confirms a pending subscription. True only when the token matched a pending row. */
export async function confirmSubscribe(
  token: unknown,
  deps: SubscribeDeps,
): Promise<boolean> {
  if (typeof token !== 'string' || !token) return false;
  const row = await deps.store.findByConfirmTokenHash(hashToken(token));
  if (!row || (row.status !== 'pending' && row.status !== 'confirmed'))
    return false;
  if (!tokenMatches(token, row.confirmTokenHash)) return false;
  const now = deps.now ?? new Date();
  // Expired links die. Rows from before expiry existed have no date: also dead,
  // resubscribe issues a fresh link.
  if (!row.confirmTokenExpiresAt || row.confirmTokenExpiresAt <= now) {
    return false;
  }
  await deps.store.update(row.id, {
    status: 'confirmed',
    confirmTokenHash: null,
    confirmTokenExpiresAt: null,
    confirmedAt: row.confirmedAt ?? now,
    ...(row.pendingKeywords !== null
      ? {
          keywords: row.pendingKeywords === '' ? null : row.pendingKeywords,
          pendingKeywords: null,
        }
      : {}),
    ...(row.pendingFrequency !== null
      ? { frequency: row.pendingFrequency, pendingFrequency: null }
      : {}),
    ...(row.pendingCity !== null
      ? {
          city: row.pendingCity === '' ? null : row.pendingCity,
          pendingCity: null,
        }
      : {}),
  });
  return true;
}

/** Marks a subscriber unsubscribed. True when the token matched any row. */
export async function unsubscribe(
  token: unknown,
  deps: SubscribeDeps,
): Promise<boolean> {
  if (typeof token !== 'string' || !token) return false;
  const row = await deps.store.findByUnsubscribeTokenHash(hashToken(token));
  if (!row) return false;
  if (!tokenMatches(token, row.unsubscribeTokenHash)) return false;
  if (row.status !== 'unsubscribed') {
    await deps.store.update(row.id, { status: 'unsubscribed' });
  }
  return true;
}

export interface DigestResult {
  frequency: DigestFrequency;
  /** Periode terkirim: tanggal Jakarta untuk harian, minggu ISO untuk mingguan. */
  period: string;
  /** Alias lama dari period, untuk pemanggil cron yang sudah ada. */
  week: string;
  sent: number;
  skipped: number;
  failed: number;
}

/** Cap per digest run. Sequential sends keep IRIS and the relay unhurried. */
export const DIGEST_CAP = 500;

/**
 * Sends one frequency's digest to confirmed subscribers of that frequency who
 * have not had this period yet, oldest first, at most DIGEST_CAP per run.
 * Daily period is the Jakarta date, weekly period is the ISO week, so a rerun
 * in the same period never double-sends and a daily run never touches weekly
 * subscribers. The store filters out this period's rows before the cap, so a
 * rerun continues with the next batch instead of starving everyone past the
 * cap. The unsubscribe token hash and period marker are persisted before
 * sending: a crash mid-send can lose one digest, never leave an emailed token
 * that the database does not know. An explicit IRIS refusal rolls the marker
 * back for retry. The IRIS idempotency key is deterministic per subscriber
 * per period.
 */
let digestChain: Promise<unknown> = Promise.resolve();

/** Serializes digest runs in this process. The store claim guards other processes. */
export function sendDigest(deps: SubscribeDeps): Promise<DigestResult> {
  const run = digestChain.then(() => sendDigestInner(deps));
  digestChain = run.catch(() => undefined);
  return run;
}

async function sendDigestInner(deps: SubscribeDeps): Promise<DigestResult> {
  const now = deps.now ?? new Date();
  const frequency = deps.frequency ?? 'weekly';
  const period = frequency === 'daily' ? jakartaDate(now) : jakartaIsoWeek(now);
  const base = { frequency, period, week: period };
  const send = deps.send ?? defaultSend;
  const rows = await deps.store.listConfirmed(DIGEST_CAP, period, frequency);
  const skipped = await deps.store.countDigestSent(period, frequency);
  if (deps.digestJobs === undefined) {
    // Feed mati: gagal jujur, periode tidak ditandai terkirim.
    return { ...base, sent: 0, skipped, failed: rows.length };
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const token = newToken();
    const previousPeriod = row.lastDigestWeek;
    const claimed = await deps.store.claimDigest(
      row.id,
      period,
      hashToken(token),
      frequency,
    );
    if (!claimed) continue;
    const params = new URLSearchParams({ token });
    if (row.keywords) params.set('kata', row.keywords);
    if (row.city) params.set('kota', row.city);
    const ok = await send({
      templateId: JOBS_DIGEST_TEMPLATE_ID,
      email: row.email,
      url: `${deps.origin}/kabar?${params.toString()}`,
      idempotencyKey: `digest-${period}-${row.id}`,
      label: 'digest lowongan',
      bodyText: digestBodyText(deps.digestJobs, row.keywords, row.city),
    });
    if (!ok) {
      await deps.store.update(row.id, { lastDigestWeek: previousPeriod });
      failed += 1;
      continue;
    }
    sent += 1;
  }
  return { ...base, sent, skipped, failed };
}

export const DIGEST_TOKEN_ENV = 'DIGEST_TOKEN';

/**
 * Gate for POST /api/subscribe/digest. Separate from STATS_TOKEN: triggering mass
 * email must not ride on the read-only stats credential. Without DIGEST_TOKEN set,
 * the endpoint answers 404.
 */
export function isDigestAuthorized(
  authorization: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const token = env[DIGEST_TOKEN_ENV]?.trim();
  if (!token || !authorization) return false;
  const presented = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  const a = Buffer.from(presented);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const CREATE_TABLE = sql`
  CREATE TABLE IF NOT EXISTS subscribers (
    id text PRIMARY KEY,
    email text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending'
      CHECK (status in ('pending', 'confirmed', 'unsubscribed')),
    confirm_token_hash text,
    confirm_token_expires_at timestamptz,
    unsubscribe_token_hash text,
    last_digest_week text,
    keywords text,
    pending_keywords text,
    frequency text NOT NULL DEFAULT 'weekly'
      CHECK (frequency in ('weekly', 'daily')),
    pending_frequency text
      CHECK (pending_frequency is null or pending_frequency in ('weekly', 'daily')),
    city text,
    pending_city text,
    last_confirm_sent_at timestamptz,
    created_at timestamptz NOT NULL,
    confirmed_at timestamptz
  )
`;

const globalForSubscribers = globalThis as unknown as {
  gencvSubscribersTable?: Promise<void>;
};

/**
 * Creates the subscribers table once per process and adds columns that
 * arrived later. Every statement is IF NOT EXISTS with a safe default, so
 * old rows keep working: frequency defaults to weekly. Migration 0008 does
 * the same by hand.
 */
const SUBSCRIBER_ALTERS = [
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS last_confirm_sent_at timestamptz`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirm_token_expires_at timestamptz`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS keywords text`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS pending_keywords text`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS frequency text NOT NULL DEFAULT 'weekly'`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS pending_frequency text`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS city text`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS pending_city text`,
  sql`DO $$ BEGIN
    ALTER TABLE subscribers ADD CONSTRAINT subscribers_frequency
      CHECK (frequency in ('weekly', 'daily'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  sql`DO $$ BEGIN
    ALTER TABLE subscribers ADD CONSTRAINT subscribers_pending_frequency
      CHECK (pending_frequency is null or pending_frequency in ('weekly', 'daily'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
];

export function ensureSubscribersTable(db: Database): Promise<void> {
  if (!globalForSubscribers.gencvSubscribersTable) {
    globalForSubscribers.gencvSubscribersTable = (async () => {
      await db.execute(CREATE_TABLE);
      for (const alter of SUBSCRIBER_ALTERS) await db.execute(alter);
    })().then(
      () => undefined,
      (error) => {
        globalForSubscribers.gencvSubscribersTable = undefined;
        throw error;
      },
    );
  }
  return globalForSubscribers.gencvSubscribersTable;
}

function toSubscriber(row: typeof subscribers.$inferSelect): Subscriber {
  return {
    ...row,
    status: row.status as SubscriberStatus,
    // Baris lama sebelum kolom frekuensi ada terbaca mingguan.
    frequency: row.frequency === 'daily' ? 'daily' : 'weekly',
    pendingFrequency:
      row.pendingFrequency === 'daily' || row.pendingFrequency === 'weekly'
        ? row.pendingFrequency
        : null,
  };
}

/** Drizzle-backed store. Ensures the table exists before every operation. */
export function drizzleSubscriberStore(db: Database): SubscriberStore {
  const ready = () => ensureSubscribersTable(db);
  return {
    async findByEmail(email) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.email, email))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async findByConfirmTokenHash(hash) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.confirmTokenHash, hash))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async findByUnsubscribeTokenHash(hash) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.unsubscribeTokenHash, hash))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async insert(subscriber) {
      await ready();
      await db.insert(subscribers).values(subscriber);
    },
    async update(id, patch) {
      await ready();
      await db.update(subscribers).set(patch).where(eq(subscribers.id, id));
    },
    async listConfirmed(limit, period, frequency) {
      await ready();
      const rows = await db
        .select()
        .from(subscribers)
        .where(
          and(
            eq(subscribers.status, 'confirmed'),
            eq(subscribers.frequency, frequency),
            or(
              isNull(subscribers.lastDigestWeek),
              ne(subscribers.lastDigestWeek, period),
            ),
          ),
        )
        .orderBy(subscribers.createdAt, subscribers.id)
        .limit(limit);
      return rows.map(toSubscriber);
    },
    async claimDigest(id, period, unsubscribeTokenHash, frequency) {
      await ready();
      const rows = await db
        .update(subscribers)
        .set({ unsubscribeTokenHash, lastDigestWeek: period })
        .where(
          and(
            eq(subscribers.id, id),
            eq(subscribers.status, 'confirmed'),
            eq(subscribers.frequency, frequency),
            or(
              isNull(subscribers.lastDigestWeek),
              ne(subscribers.lastDigestWeek, period),
            ),
          ),
        )
        .returning({ id: subscribers.id });
      return rows.length === 1;
    },
    async countDigestSent(period, frequency) {
      await ready();
      const [row] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(subscribers)
        .where(
          and(
            eq(subscribers.status, 'confirmed'),
            eq(subscribers.frequency, frequency),
            eq(subscribers.lastDigestWeek, period),
          ),
        );
      return row?.count ?? 0;
    },
  };
}
