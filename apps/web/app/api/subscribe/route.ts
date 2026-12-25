import { getDb } from '@/lib/sync/db';
import { rateLimit } from '@/lib/rate-limit';
import { readJsonCapped } from '@/lib/http-body';
import { verifyTurnstile } from '@/lib/turnstile';
import { SITE_URL } from '@/lib/seo';
import {
  clientIp,
  drizzleSubscriberStore,
  requestSubscribe,
} from '@/lib/subscribe';

/**
 * Subscribe to the new-jobs digest. `POST { email, keywords?, frequency?, city? }`.
 * Frequency is 'weekly' (default) or 'daily'.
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
  const db = getDb();
  if (!db) return Response.json(GENERIC);

  // Rate limit and byte cap before parsing: a giant body must not cost
  // memory and CPU before either brake applies. Same generic answer.
  const ip = clientIp(request.headers);
  const limit = await rateLimit(`subscribe:${ip}`, 5, 60_000);
  if (!limit.ok) return Response.json(GENERIC);

  // Captcha before parsing or sending mail. Same generic answer on failure, so the
  // response still reveals nothing about the address.
  if (!(await verifyTurnstile(request.headers.get('x-turnstile-token'), ip))) {
    return Response.json(GENERIC);
  }

  const parsed = await readJsonCapped(request, 4096);
  if (!parsed.ok) return Response.json(GENERIC);
  const body = parsed.value as {
    email?: unknown;
    keywords?: unknown;
    frequency?: unknown;
    city?: unknown;
  } | null;
  const email = body?.email;
  const keywords = body?.keywords;
  const frequency = body?.frequency;
  const city = body?.city;

  void requestSubscribe(
    email,
    { store: drizzleSubscriberStore(db), origin: SITE_URL },
    keywords,
    { frequency, city },
  ).catch((error) => {
    console.error('Subscribe gagal diproses', {
      message: error instanceof Error ? error.message : 'unknown',
    });
  });

  return Response.json(GENERIC);
}
