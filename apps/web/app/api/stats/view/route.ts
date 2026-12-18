import { getDb } from '@/lib/sync/db';
import { rateLimit } from '@/lib/rate-limit';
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
  let path: unknown;
  try {
    path = ((await request.json()) as { path?: unknown })?.path;
  } catch {
    return new Response(null, { status: 400 });
  }

  const db = getDb();
  if (!db) return new Response(null, { status: 204 });

  const ip =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown';
  const limit = await rateLimit(`stats-view:${ip}`, 120, 60_000);
  if (!limit.ok) return new Response(null, { status: 204 });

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
