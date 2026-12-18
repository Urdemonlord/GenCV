import { getDb } from '@/lib/sync/db';
import { SITE_URL } from '@/lib/seo';
import { confirmSubscribe, drizzleSubscriberStore } from '@/lib/subscribe';

/**
 * Confirm link from the subscribe email. Success lands on /lowongan with a banner.
 * An invalid or spent token gets one plain page, no detail about which case it was.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function plainPage(title: string, body: string): Response {
  return new Response(
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Ayo Kerja</title></head><body style="font-family:system-ui,sans-serif;margin:2rem auto;max-width:32rem;padding:0 1rem;color:#071a4a"><h1 style="font-size:1.5rem">${title}</h1><p>${body}</p><p><a href="/lowongan">Lihat lowongan terbaru</a></p></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token');
  const db = getDb();
  if (!db) {
    return plainPage(
      'Tautan tidak berlaku',
      'Tautan konfirmasi ini tidak bisa dipakai. Coba berlangganan lagi dari halaman lowongan.',
    );
  }
  const ok = await confirmSubscribe(token, {
    store: drizzleSubscriberStore(db),
    origin: SITE_URL,
  }).catch(() => false);
  if (!ok) {
    return plainPage(
      'Tautan tidak berlaku',
      'Tautan konfirmasi ini tidak bisa dipakai. Mungkin sudah pernah dipakai, atau sudah diganti tautan yang lebih baru. Coba berlangganan lagi dari halaman lowongan.',
    );
  }
  return Response.redirect(`${SITE_URL}/lowongan?subscribed=1`, 303);
}
