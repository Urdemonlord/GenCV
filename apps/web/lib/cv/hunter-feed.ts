import {
  HUNTER_FEED_URL,
  parseHunterJobs,
  type HunterParseResult,
} from './hunter';

/** Feed ditulis cron harian; cache satu jam cukup segar dan menghemat request ke GitHub. */
const FEED_TTL_MS = 3_600_000;
/** Jeda sebelum mencoba lagi setelah refresh gagal, supaya GitHub yang down tidak dihantam tiap request. */
const RETRY_DELAY_MS = 60_000;
const FETCH_TIMEOUT_MS = 15_000;

interface FeedCache {
  result: HunterParseResult | null;
  freshUntil: number;
  retryAfter: number;
  inFlight: Promise<HunterParseResult | null> | null;
}

/**
 * Cache feed di memori proses, bukan Data Cache Next.js.
 *
 * Data Cache Next menolak entri di atas 2 MB. Feed sudah 2,49 MB pada
 * 2026-12-23 (677 lowongan), jadi fetch dengan `next.revalidate` gagal
 * tercache pada setiap request: log penuh error dan GitHub diunduh ulang
 * terus. Di sini fetch memakai `no-store` dan hasil parse disimpan sendiri,
 * tanpa memotong deskripsi atau data feed apa pun.
 *
 * Disimpan di globalThis supaya satu proses server hanya memegang satu
 * salinan, walau modul ini ikut terbundel ke beberapa route.
 */
const globalStore = globalThis as typeof globalThis & {
  __ayokerjaHunterFeedCache?: FeedCache;
};

function cache(): FeedCache {
  globalStore.__ayokerjaHunterFeedCache ??= {
    result: null,
    freshUntil: 0,
    retryAfter: 0,
    inFlight: null,
  };
  return globalStore.__ayokerjaHunterFeedCache;
}

function refresh(store: FeedCache): Promise<HunterParseResult | null> {
  store.inFlight ??= (async () => {
    try {
      const response = await fetch(HUNTER_FEED_URL, {
        cache: 'no-store',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`feed HTTP ${response.status}`);
      const result = parseHunterJobs(await response.json());
      if (result.jobs.length === 0) throw new Error('feed kosong');
      store.result = result;
      store.freshUntil = Date.now() + FEED_TTL_MS;
      store.retryAfter = 0;
      return result;
    } catch {
      // Feed lama tetap dilayani. Tanpa cache, halaman mencoba lagi dari browser.
      store.retryAfter = Date.now() + RETRY_DELAY_MS;
      return store.result;
    } finally {
      store.inFlight = null;
    }
  })();
  return store.inFlight;
}

/**
 * Ambil feed hunter di server, supaya /lowongan dikirim dengan daftar lowongan sudah
 * ada di HTML (bisa diindeks mesin pencari, tampil tanpa menunggu JavaScript).
 * Null bila feed tidak terjangkau atau kosong dan belum ada salinan tersimpan:
 * halaman lalu mencoba lagi dari browser.
 */
export async function fetchHunterFeed(): Promise<HunterParseResult | null> {
  const store = cache();
  const now = Date.now();
  if (store.result && now < store.freshUntil) return store.result;
  if (store.result) {
    // Kedaluwarsa tapi ada salinan: layani yang lama, segarkan di latar.
    if (!store.inFlight && now >= store.retryAfter) void refresh(store);
    return store.result;
  }
  if (!store.inFlight && now < store.retryAfter) return null;
  return refresh(store);
}
