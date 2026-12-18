import { getDb } from '@/lib/sync/db';
import { isStatsAuthorized, readStats } from '@/lib/stats';

/**
 * Usage numbers for the owner. `GET` with `Authorization: Bearer <STATS_TOKEN>`.
 *
 * Without STATS_TOKEN set, or with a wrong token, this answers 404: the endpoint
 * does not exist as far as anyone else can tell.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isStatsAuthorized(request.headers.get('authorization'))) {
    return new Response(null, { status: 404 });
  }
  const db = getDb();
  if (!db)
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  return Response.json(await readStats(db));
}
