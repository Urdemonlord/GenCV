/**
 * Hunter feed parsing (dipakai server untuk render /lowongan dan browser untuk impor manual).
 *
 * The VPS hunter writes `jobs.json`: an array of job postings found by JobSpy
 * (LinkedIn / Indeed / Glassdoor). This module only validates and de-duplicates
 * that file so the /lowongan page can list it. It never fetches a job board,
 * never applies, and never invents a description: a job without a `description`
 * keeps an empty job description, and the user pastes the full ad in the editor.
 */

export interface HunterJob {
  site: string;
  title: string;
  company: string;
  /** URL logo perusahaan bila feed membawanya; '' bila tidak ada. */
  companyLogo: string;
  location: string;
  datePosted: string;
  /** Tanggal terakhir lowongan diverifikasi masih buka (YYYY-MM-DD); '' bila belum pernah dicek. */
  lastChecked: string;
  jobType: string;
  isRemote: boolean;
  jobUrl: string;
  description: string;
  flagDemoLike: boolean;
  /** Gaji terstruktur dari feed, atau hasil ekstraksi konservatif dari deskripsi. Null bila tidak jelas. */
  salary: JobSalary | null;
}

export interface JobSalary {
  currency: string;
  interval: 'hour' | 'week' | 'month' | 'year';
  minAmount: number | null;
  maxAmount: number | null;
}

export interface HunterParseResult {
  jobs: HunterJob[];
  /** Entries dropped because they lacked a title, company, or job link. */
  skipped: number;
}

/** A job ad is long, but a pasted-in feed file should not be unbounded. */
const MAX_DESCRIPTION_CHARS = 50_000;

const asText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * Tanggal cek terakhir hanya diterima dalam format YYYY-MM-DD yang benar
 * di kalender dan tidak di masa depan (zona Asia/Jakarta). Satu validator
 * ini dipakai parser feed dan kartu lowongan, supaya aturannya tidak
 * bercabang. Nilai lain ditolak: kartu tidak pernah menampilkan kesegaran
 * yang tidak terbukti.
 */
export function parseCheckedDate(
  value: unknown,
): { year: number; month: number; day: number } | null {
  const text = asText(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leap ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1];
  if (day < 1 || day > daysInMonth) return null;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  if (text > today) return null;
  return { year, month, day };
}

const asCheckedDate = (value: unknown): string =>
  parseCheckedDate(value) ? asText(value) : '';

/**
 * Logo hanya diterima dari URL http(s) absolut. Nilai lain (relatif,
 * javascript:, data:) dibuang supaya kartu tidak pernah me-render sumber
 * tak terpercaya dari file feed.
 */
const asHttpUrl = (value: unknown): string => {
  const url = asText(value);
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname
      ? url
      : '';
  } catch {
    return '';
  }
};

const SALARY_PERIOD: Record<string, JobSalary['interval']> = {
  hour: 'hour',
  jam: 'hour',
  week: 'week',
  minggu: 'week',
  month: 'month',
  bulan: 'month',
  year: 'year',
  tahun: 'year',
};

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '');
  // 3.000.000 dan 3,000,000 adalah ribuan. 2.500 juga ribuan dalam konteks gaji.
  const normalized = cleaned
    .replace(/\.(?=\d{3}\b)/g, '')
    .replace(/,(?=\d{3}\b)/g, '');
  const value = Number(normalized.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Ekstraksi gaji konservatif dari deskripsi: hanya pola mata uang eksplisit
 * plus angka plus periode eksplisit. Anggaran belajar dan tunjangan ditolak.
 * Pola ambigu mengembalikan null, gaji tidak pernah dikarang.
 */
export function extractSalary(description: string): JobSalary | null {
  const pattern =
    /\b(USD|IDR|EUR|CAD|SGD|AUD|GBP|Rp\.?)(\s*)([\d][\d.,]*)\s*(?:[-\u2013\u2014]|to|sampai)?\s*([\d][\d.,]*)?\s*(?:\/|per\s+|a\s+)(hour|jam|week|minggu|month|bulan|year|tahun)\b/gi;
  for (const match of description.matchAll(pattern)) {
    // Kata anggaran/tunjangan bisa sebelum atau sesudah angka. Lewati
    // kecocokan itu, lanjut cari gaji sungguhan berikutnya.
    const before = description.slice(
      Math.max(0, match.index - 60),
      match.index,
    );
    const after = description.slice(
      match.index + match[0].length,
      match.index + match[0].length + 60,
    );
    // Hanya kalimat yang sama: kata di kalimat lain tidak menolak gaji ini.
    const context =
      before.slice(before.lastIndexOf('.') + 1) +
      after.slice(
        0,
        after.indexOf('.') === -1 ? undefined : after.indexOf('.'),
      );
    if (/budget|anggaran|allowance|tunjangan|learning/i.test(context)) continue;
    const first = parseAmount(match[3]);
    const second = match[4] ? parseAmount(match[4]) : null;
    if (first === null) continue;
    const currency = /^rp/i.test(match[1]) ? 'IDR' : match[1].toUpperCase();
    return {
      currency,
      interval: SALARY_PERIOD[match[5].toLowerCase()],
      minAmount: second !== null ? Math.min(first, second) : null,
      maxAmount: second !== null ? Math.max(first, second) : first,
    };
  }
  return null;
}

function structuredSalary(record: Record<string, unknown>): JobSalary | null {
  const currency = asText(record.currency).toUpperCase();
  const interval = asText(record.interval).toLowerCase();
  const amount = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : null;
  const min = amount(record.min_amount);
  const max = amount(record.max_amount);
  if (
    !currency ||
    !(interval in SALARY_PERIOD) ||
    (min === null && max === null)
  )
    return null;
  return {
    currency,
    interval: SALARY_PERIOD[interval],
    minAmount: min !== null && max !== null ? Math.min(min, max) : min,
    maxAmount: min !== null && max !== null ? Math.max(min, max) : max,
  };
}

const INTERVAL_LABEL: Record<JobSalary['interval'], string> = {
  hour: 'jam',
  week: 'minggu',
  month: 'bulan',
  year: 'tahun',
};

/** Label gaji untuk kartu dan halaman detail. Null bila gaji tidak diketahui. */
export function salaryLabel(salary: JobSalary | null): string | null {
  if (!salary) return null;
  const fmt = (n: number) => n.toLocaleString('id-ID');
  const range =
    salary.minAmount !== null && salary.maxAmount !== null
      ? `${fmt(salary.minAmount)} sampai ${fmt(salary.maxAmount)}`
      : fmt((salary.maxAmount ?? salary.minAmount) as number);
  return `${salary.currency} ${range} per ${INTERVAL_LABEL[salary.interval]}`;
}

/**
 * ID stabil lowongan untuk URL /lowongan/[id]: angka LinkedIn dan JobStreet,
 * UUID Glints, dengan awalan sumber supaya tidak bentrok antar sumber.
 */
export function jobSlug(
  job: Pick<HunterJob, 'site' | 'jobUrl'>,
): string | null {
  const site = job.site.toLowerCase();
  const uuid = job.jobUrl.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  );
  if (uuid) return `${site}-${uuid[0].toLowerCase()}`;
  const numeric = job.jobUrl.match(/(\d{5,})(?:\/?(?:\?.*)?)?$/);
  if (numeric) return `${site}-${numeric[1]}`;
  const view = job.jobUrl.match(/jobs\/view\/(\d+)/);
  if (view) return `${site}-${view[1]}`;
  return null;
}

export function parseHunterJobs(parsed: unknown): HunterParseResult {
  if (!Array.isArray(parsed)) return { jobs: [], skipped: 0 };
  const seen = new Set<string>();
  const jobs: HunterJob[] = [];
  let skipped = 0;
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) {
      skipped += 1;
      continue;
    }
    const record = entry as Record<string, unknown>;
    const title = asText(record.title);
    const company = asText(record.company);
    const jobUrl = asHttpUrl(record.job_url ?? record.jobUrl);
    if (!title || !company || !jobUrl) {
      skipped += 1;
      continue;
    }
    // Same posting listed by two boards under different URLs is kept twice:
    // the URL is the only stable identity the feed guarantees.
    if (seen.has(jobUrl)) continue;
    seen.add(jobUrl);
    jobs.push({
      site: asText(record.site),
      title,
      company,
      companyLogo: asHttpUrl(record.company_logo ?? record.companyLogo),
      location: asText(record.location),
      datePosted: asText(record.date_posted ?? record.datePosted),
      lastChecked: asCheckedDate(record.last_checked ?? record.lastChecked),
      jobType: asText(record.job_type ?? record.jobType),
      isRemote: record.is_remote === true || record.isRemote === true,
      jobUrl,
      description: asText(record.description).slice(0, MAX_DESCRIPTION_CHARS),
      flagDemoLike:
        record.flag_demo_like === true || record.flagDemoLike === true,
      salary:
        structuredSalary(record) ?? extractSalary(asText(record.description)),
    });
  }
  return { jobs, skipped };
}

/**
 * Feed publik hunter: jobs.json yang ditulis cron harian VPS ke repo data
 * publik dan dibaca halaman /lowongan langsung. Isinya hanya lowongan publik
 * (judul, perusahaan, link), tanpa data pribadi, jadi aman dipublikasikan.
 */
export const HUNTER_FEED_URL =
  'https://raw.githubusercontent.com/Urdemonlord/gencv-hunter-feed/main/jobs.json';

/** Title for the CV created from a hunter job. */
export function cvTitleForJob(job: HunterJob): string {
  return `CV ${job.title} \u2013 ${job.company}`;
}

/**
 * Job boards, as honestly as the hunter can claim them.
 *
 * `aktif` boards are the ones the daily VPS cron actually searches.
 * `didukung` boards are ones JobSpy can search but the daily cron does not
 * run yet, so they must not be presented as covered. `belum` boards are the
 * ones users keep asking about (JobStreet, Glints): no public search API and
 * no JobSpy board, so the hunter cannot search them — they are collected
 * manually by the daily collection cron instead.
 */
export type HunterPortalStatus = 'aktif' | 'didukung' | 'belum';

export interface HunterPortal {
  name: string;
  status: HunterPortalStatus;
  note: string;
}

export const HUNTER_PORTALS: HunterPortal[] = [
  { name: 'LinkedIn', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'Indeed', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'Glassdoor', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'ZipRecruiter', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'Bayt', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'Naukri', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'BDJobs', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'HelloWork', status: 'aktif', note: 'Dicari hunter harian.' },
  { name: 'Google Jobs', status: 'aktif', note: 'Dicari hunter harian.' },
  {
    name: 'JobStreet',
    status: 'belum',
    note: 'Tidak ada API publik / board JobSpy — dikumpulkan manual lewat koleksi harian.',
  },
  {
    name: 'Glints',
    status: 'belum',
    note: 'Tidak ada API publik / board JobSpy — dikumpulkan manual lewat koleksi harian.',
  },
];
