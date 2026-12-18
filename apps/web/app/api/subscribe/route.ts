import { getDb } from '@/lib/sync/db';
import { rateLimit } from '@/lib/rate-limit';
import { SITE_URL } from '@/lib/seo';
import { drizzleSubscriberStore, requestSubscribe } from '@/lib/subscribe';

/**
 * Subscribe to the weekly new-jobs digest. `POST { email }`.
 *
 * The response is identical for a new address, a pending one, a confirmed one, and a
 * malformed one, so the endpoint cannot be used to probe who is subscribed. A confirm
 * email is sent fire-and-forget for the same reason: awaiting IRIS would leak timing.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GENERIC = {
  message:
    'Kalau email itu valid, tautan konfirmasi sudah dikirim. Cek inbox kamu.',
};

export async function POST(request: Request) {
  let email: unknown;
  try {
    email = ((await request.json()) as { email?: unknown })?.email;
  } catch {
    return Response.json(GENERIC);
  }

  const db = getDb();
  if (!db) return Response.json(GENERIC);

  const ip =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown';
  const limit = await rateLimit(`subscribe:${ip}`, 5, 60_000);
  if (!limit.ok) return Response.json(GENERIC);

  void requestSubscribe(email, {
    store: drizzleSubscriberStore(db),
    origin: SITE_URL,
  }).catch((error) => {
    console.error('Subscribe gagal diproses', {
      message: error instanceof Error ? error.message : 'unknown',
    });
  });

  return Response.json(GENERIC);
}
