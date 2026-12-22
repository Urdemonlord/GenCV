import { getDb } from '@/lib/sync/db';
import { SITE_URL } from '@/lib/seo';
import { confirmSubscribe, drizzleSubscriberStore } from '@/lib/subscribe';

/**
 * Confirm link from the subscribe email. GET only shows a button page and changes
 * nothing, because mail scanners prefetch links and a prefetched GET would confirm
 * subscriptions the mailbox owner never asked for. The button POST confirms.
 * Success lands on /lowongan with a banner. An invalid or spent token gets one
 * plain page, no detail about which case it was.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function page(title: string, inner: string): Response {
  return new Response(
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Ayo Kerja</title></head><body style="font-family:system-ui,sans-serif;margin:2rem auto;max-width:32rem;padding:0 1rem;color:#071a4a"><h1 style="font-size:1.5rem">${title}</h1>${inner}<p><a href="/lowongan">Lihat lowongan terbaru</a></p></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  return page(
    'Konfirmasi langganan',
    `<p>Tekan tombol ini untuk mulai menerima kabar lowongan baru Ayo Kerja sesuai pilihan frekuensimu.</p><form method="post" action="/api/subscribe/confirm"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit" style="min-height:44px;padding:0 1.5rem;border:0;border-radius:14px;background:#0035ad;color:#fff;font-weight:800;cursor:pointer">Ya, konfirmasi langganan</button></form>`,
  );
}

export async function POST(request: Request) {
  let token: unknown;
  try {
    token = (await request.formData()).get('token');
  } catch {
    token = null;
  }
  const db = getDb();
  const ok =
    db &&
    (await confirmSubscribe(token, {
      store: drizzleSubscriberStore(db),
      origin: SITE_URL,
    }).catch(() => false));
  if (!ok) {
    return page(
      'Tautan tidak berlaku',
      '<p>Tautan konfirmasi ini tidak bisa dipakai. Mungkin sudah pernah dipakai, atau sudah diganti tautan yang lebih baru. Coba berlangganan lagi dari halaman lowongan.</p>',
    );
  }
  return Response.redirect(`${SITE_URL}/lowongan?subscribed=1`, 303);
}
