/**
 * Status lamaran dan bookmark per lowongan, sinkron antar perangkat.
 * Gabungan per field: status dan bookmark punya jam ubah sendiri,
 * yang terbaru menang. Nilai null adalah tombstone, bukan data hilang.
 */
export type TrackingStatus =
  'tersimpan' | 'melamar' | 'dipanggil' | 'ditolak' | 'diterima';

export interface JobTrackingEntry {
  jobUrl: string;
  status: TrackingStatus | null;
  statusUpdatedAt: number;
  saved: boolean;
  savedUpdatedAt: number;
}

const VALID = new Set([
  'tersimpan',
  'melamar',
  'dipanggil',
  'ditolak',
  'diterima',
]);

export function isTrackingEntry(value: unknown): value is JobTrackingEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.jobUrl === 'string' &&
    e.jobUrl.length > 0 &&
    e.jobUrl.length <= 500 &&
    (e.status === null ||
      (typeof e.status === 'string' && VALID.has(e.status))) &&
    typeof e.statusUpdatedAt === 'number' &&
    Number.isFinite(e.statusUpdatedAt) &&
    e.statusUpdatedAt >= 0 &&
    typeof e.saved === 'boolean' &&
    typeof e.savedUpdatedAt === 'number' &&
    Number.isFinite(e.savedUpdatedAt) &&
    e.savedUpdatedAt >= 0
  );
}

/** Gabung dua daftar entri. Per lowongan dan per field, jam terbaru menang. */
export function mergeTracking(
  a: JobTrackingEntry[],
  b: JobTrackingEntry[],
): JobTrackingEntry[] {
  const map = new Map<string, JobTrackingEntry>();
  for (const entry of [...a, ...b]) {
    const prev = map.get(entry.jobUrl);
    if (!prev) {
      map.set(entry.jobUrl, { ...entry });
      continue;
    }
    if (entry.statusUpdatedAt > prev.statusUpdatedAt) {
      prev.status = entry.status;
      prev.statusUpdatedAt = entry.statusUpdatedAt;
    }
    if (entry.savedUpdatedAt > prev.savedUpdatedAt) {
      prev.saved = entry.saved;
      prev.savedUpdatedAt = entry.savedUpdatedAt;
    }
  }
  return [...map.values()].sort((x, y) => x.jobUrl.localeCompare(y.jobUrl));
}

const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Buang tombstone tua supaya batch sinkron tidak tumbuh tanpa batas. */
export function pruneTracking(
  entries: JobTrackingEntry[],
  now: number = Date.now(),
): JobTrackingEntry[] {
  return entries.filter(
    (entry) =>
      entry.status !== null ||
      entry.saved ||
      Math.max(entry.statusUpdatedAt, entry.savedUpdatedAt) >
        now - TOMBSTONE_TTL_MS,
  );
}

/** Seribu entri dengan jam ubah terbaru, untuk cap batch sinkron. */
export function newestTracking(
  entries: JobTrackingEntry[],
  cap = 1000,
): JobTrackingEntry[] {
  return [...entries]
    .sort(
      (a, b) =>
        Math.max(b.statusUpdatedAt, b.savedUpdatedAt) -
        Math.max(a.statusUpdatedAt, a.savedUpdatedAt),
    )
    .slice(0, cap);
}
