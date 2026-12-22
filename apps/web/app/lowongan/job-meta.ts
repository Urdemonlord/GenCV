import { parseCheckedDate, type HunterJob } from '@/lib/cv/hunter';

/**
 * Helper murni tentang lowongan (nama sumber, tipe, remote). Dipisah dari
 * job-card.tsx yang client component supaya server juga bisa memakainya
 * untuk menghitung jumlah tab/sumber tanpa mengirim seluruh feed ke browser.
 */

const SITE_NAMES: Record<string, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  glassdoor: 'Glassdoor',
  zip_recruiter: 'ZipRecruiter',
  hellowork: 'HelloWork',
  bdjobs: 'BDJobs',
  naukri: 'Naukri',
  bayt: 'Bayt',
  google: 'Google',
  jobstreet: 'JobStreet',
  glints: 'Glints',
  wellfound: 'Wellfound',
  remoteok: 'Remote OK',
  kalibrr: 'Kalibrr',
  kitalulus: 'KitaLulus',
  karir: 'Karir.com',
  pintarnya: 'Pintarnya',
};

export function siteName(site: string) {
  const key = site.toLowerCase();
  if (SITE_NAMES[key]) return SITE_NAMES[key];
  if (!site) return 'Lainnya';
  // Site baru yang belum dipetakan: "zip_recruiter" -> "Zip Recruiter".
  return site
    .split(/[_-]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** jobType feed adalah teks bebas JobSpy ("fulltime", "parttime, contract", …). */
export type JobType = 'full-time' | 'part-time' | 'internship' | 'contract';

export function normalizedType(job: HunterJob): JobType | null {
  const raw = job.jobType.toLowerCase();
  if (raw.includes('full')) return 'full-time';
  if (raw.includes('part')) return 'part-time';
  if (raw.includes('intern')) return 'internship';
  if (raw.includes('contract')) return 'contract';
  return null;
}

export function isRemoteJob(job: HunterJob): boolean {
  return job.isRemote || /remote|jarak jauh/i.test(job.location ?? '');
}

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Tanggal cek terakhir format Indonesia pendek. Di modul netral ini supaya
 * halaman server (detail, kabar) dan kartu client memakai aturan yang sama.
 */
export function formatCheckedDate(lastChecked: string): string | null {
  const parsed = parseCheckedDate(lastChecked);
  if (!parsed) return null;
  return `${parsed.day} ${MONTHS_ID[parsed.month - 1]} ${parsed.year}`;
}
