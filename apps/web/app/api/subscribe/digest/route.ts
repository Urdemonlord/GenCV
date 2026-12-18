import { getDb } from '@/lib/sync/db';
import { SITE_URL } from '@/lib/seo';
import {
  drizzleSubscriberStore,
  isDigestAuthorized,
  sendDigest,
} from '@/lib/subscribe';

/**
 * Sends this week's new-jobs digest to confirmed subscribers.
 * `POST` with `Authorization: Bearer <DIGEST_TOKEN>`, its own gate, separate from
 * the read-only STATS_TOKEN.
 * Without the token this answers 404. Safe to rerun in the same week: subscribers
 * already sent are skipped, and IRIS deduplicates on a deterministic key.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isDigestAuthorized(request.headers.get('authorization'))) {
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
