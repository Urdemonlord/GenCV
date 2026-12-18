import { getDb } from '@/lib/sync/db';
import { isStatsAuthorized } from '@/lib/stats';
import { SITE_URL } from '@/lib/seo';
import { drizzleSubscriberStore, sendDigest } from '@/lib/subscribe';

/**
 * Sends this week's new-jobs digest to confirmed subscribers.
 * `POST` with `Authorization: Bearer <STATS_TOKEN>`, same gate as /api/stats.
 * Without the token this answers 404. Safe to rerun in the same week: subscribers
 * already sent are skipped, and IRIS deduplicates on a deterministic key.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isStatsAuthorized(request.headers.get('authorization'))) {
    return new Response(null, { status: 404 });
  }
  const db = getDb();
  if (!db) {
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  }
  const result = await sendDigest({
    store: drizzleSubscriberStore(db),
    origin: SITE_URL,
  });
  return Response.json(result);
}
