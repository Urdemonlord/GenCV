import { getDb } from '@/lib/sync/db';
import { SITE_URL } from '@/lib/seo';
import { drizzleSubscriberStore, unsubscribe } from '@/lib/subscribe';
import { readJsonCapped } from '@/lib/http-body';

/**
 * Unsubscribe action, called by POST from the /berhenti-berlangganan landing page.
 * Never a GET: mail scanners prefetch links, and a prefetched unsubscribe would
 * silently drop people who never clicked.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await readJsonCapped(request, 4096);
  if (!parsed.ok) return Response.json({ ok: false });
  const token = (parsed.value as { token?: unknown } | null)?.token;
  const db = getDb();
  if (!db) return Response.json({ ok: false });
  const ok = await unsubscribe(token, {
    store: drizzleSubscriberStore(db),
    origin: SITE_URL,
  }).catch(() => false);
  return Response.json({ ok });
}
