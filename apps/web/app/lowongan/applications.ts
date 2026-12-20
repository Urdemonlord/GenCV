/**
 * Status lamaran per lowongan, disimpan di perangkat ini.
 * Kunci localStorage baru, kunci lama tidak diubah.
 */
export const APPLICATIONS_KEY = 'gencv:applications';

export type ApplicationStatus =
  'tersimpan' | 'melamar' | 'dipanggil' | 'ditolak' | 'diterima';

export const APPLICATION_STATUSES: { id: ApplicationStatus; label: string }[] =
  [
    { id: 'tersimpan', label: 'Tersimpan' },
    { id: 'melamar', label: 'Sudah melamar' },
    { id: 'dipanggil', label: 'Dipanggil' },
    { id: 'ditolak', label: 'Ditolak' },
    { id: 'diterima', label: 'Diterima' },
  ];

const VALID = new Set(APPLICATION_STATUSES.map((s) => s.id));

/** Urai isi localStorage. Nilai rusak atau status tak dikenal dibuang. */
export function parseApplications(
  raw: string | null,
): Map<string, ApplicationStatus> {
  const map = new Map<string, ApplicationStatus>();
  if (!raw) return map;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return map;
    for (const [url, status] of Object.entries(parsed)) {
      if (
        typeof status === 'string' &&
        VALID.has(status as ApplicationStatus)
      ) {
        map.set(url, status as ApplicationStatus);
      }
    }
  } catch {
    return map;
  }
  return map;
}

export function serializeApplications(
  map: Map<string, ApplicationStatus>,
): string {
  return JSON.stringify(Object.fromEntries(map));
}

/**
 * Status yang ditampilkan di kartu. Bookmark adalah satu-satunya sumber
 * kebenaran untuk Tersimpan: status lama 'tersimpan' di peta tidak pernah
 * mengalahkan bookmark. Status lain tampil apa adanya.
 */
export function displayStatus(
  status: ApplicationStatus | undefined,
  isSaved: boolean,
): ApplicationStatus | '' {
  if (status && status !== 'tersimpan') return status;
  return isSaved ? 'tersimpan' : '';
}

/**
 * URL yang benar-benar dilacak sebagai lamaran. Kunci lama 'tersimpan'
 * bukan lamaran, bookmark yang menentukan, jadi tidak ikut terhitung
 * dan tidak memunculkan lowongan di Lamaran Saya.
 */
export function trackedApplicationUrls(
  map: Map<string, ApplicationStatus>,
): Set<string> {
  const urls = new Set<string>();
  for (const [url, status] of map) {
    if (status !== 'tersimpan') urls.add(url);
  }
  return urls;
}
