/**
 * Error muat chunk: tab lama menunjuk file JS rilis sebelumnya yang sudah
 * tidak ada di server sesudah deploy. Obatnya muat ulang halaman sekali,
 * HTML baru menunjuk chunk yang ada. Bukan error aplikasi biasa.
 */
export function isChunkLoadError(value: unknown): boolean {
  const text =
    value instanceof Error
      ? `${value.name} ${value.message}`
      : typeof value === 'string'
        ? value
        : '';
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(
    text,
  );
}

const RELOAD_KEY = 'gencv:chunk-reload-at';
const RELOAD_WINDOW_MS = 30_000;

/**
 * Muat ulang sekali per jendela waktu. Kalau sesudah muat ulang chunk masih
 * gagal, berhenti: loop muat ulang lebih buruk daripada halaman error.
 */
export function reloadOnceForChunkError(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  reload: () => void,
  now = Date.now(),
): boolean {
  try {
    const last = Number(storage.getItem(RELOAD_KEY)) || 0;
    if (now - last < RELOAD_WINDOW_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    // sessionStorage ditolak: tetap muat ulang, guard-nya yang hilang.
  }
  reload();
  return true;
}
