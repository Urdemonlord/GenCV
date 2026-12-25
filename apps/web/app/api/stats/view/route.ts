import { getDb } from '@/lib/sync/db';
import { clientKey, rateLimit } from '@/lib/rate-limit';
import { readJsonCapped } from '@/lib/http-body';
import { recordView } from '@/lib/stats';

/**
 * Pageview beacon. `POST { path }` counts one view in the daily counter.
 *
 * Answers 204 for every well-formed path, counted or not, so the beacon never leaks
 * server state and never breaks a page. The per-IP cap only blunts count inflation;
 * the IP itself is never stored.
 */
export const runtime = 'nodejs';

export async function POST(request: Request) {
  const db = getDb();
  if (!db) return new Response(null, { status: 204 });

  const limit = await rateLimit(
    `stats-view:${clientKey(request.headers)}`,
    120,
    60_000,
  );
  if (!limit.ok) return new Response(null, { status: 204 });

  const parsed = await readJsonCapped(request, 2048);
  if (!parsed.ok) return new Response(null, { status: 400 });
  const path = (parsed.value as { path?: unknown } | null)?.path;

  try {
    const counted = await recordView(db, path);
    return new Response(null, { status: counted ? 204 : 400 });
  } catch (error) {
    console.error('Stats view gagal dicatat', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return new Response(null, { status: 204 });
  }
}
