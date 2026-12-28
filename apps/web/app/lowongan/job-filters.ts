import type { KeywordMatch } from '@/lib/cv/analysis/keywords';
import type { HunterJob } from '@/lib/cv/hunter';
import { isRemoteJob, normalizedType, siteName } from './job-meta';
import type {
  ExperienceBand,
  JobListVariant,
  Sort,
  Tab,
  View,
} from './job-list-types';

/**
 * Perkiraan band pengalaman dari teks lowongan (judul + deskripsi) — BUKAN
 * data resmi sumber. Pola yang dikenali: "senior", "entry level",
 * "fresh graduate", "junior", rentang "X–Y tahun/years", "X+ tahun/years",
 * dan "minimal X tahun/years". Lowongan tanpa pola yang dikenali
 * mengembalikan null dan tidak lolos filter pengalaman yang aktif.
 */
export function experienceBand(job: HunterJob): ExperienceBand | null {
  const text = `${job.title} ${job.description ?? ''}`;
  if (/\bsenior\b/i.test(text)) return 'senior';
  const plus = text.match(/(\d+)\s*\+\s*(tahun|years?)\b/i);
  if (plus) {
    const years = Number(plus[1]);
    if (years >= 5) return 'senior';
    if (years <= 1) return 'entry';
    if (years <= 3) return '1-3';
    return '2-5';
  }
  if (/\b(entry level|fresh graduate|junior)\b/i.test(text)) return 'entry';
  const range = text.match(/(\d+)\s*[-–]\s*(\d+)\s*(tahun|years?)\b/i);
  if (range) {
    const hi = Number(range[2]);
    if (hi <= 1) return 'entry';
    if (hi <= 3) return '1-3';
    if (hi <= 5) return '2-5';
    return 'senior';
  }
  const min = text.match(
    /\b(minimal|minimum|at least|pengalaman)\s*(\d+)\s*(tahun|years?)\b/i,
  );
  if (min) {
    const years = Number(min[2]);
    if (years <= 1) return 'entry';
    if (years <= 3) return '1-3';
    if (years <= 5) return '2-5';
    return 'senior';
  }
  return null;
}

export function tabMatches(job: HunterJob, tab: Tab): boolean {
  if (tab === 'all') return true;
  if (tab === 'remote') return isRemoteJob(job);
  return normalizedType(job) === tab;
}

export function postedTime(job: HunterJob): number {
  // datePosted feed biasanya ISO (2026-11-02); yang tak terurai dianggap paling
  // lama supaya tidak tiba-tiba meloncat ke atas saat diurutkan terbaru.
  const time = Date.parse(job.datePosted);
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Jumlah per tab, dihitung dari feed yang nyata (bukan angka mockup).
 * Di halaman remote, tab "Semua" berarti semua lowongan remote.
 */
export function countTabs(
  jobs: HunterJob[],
  variant: JobListVariant = 'all',
): Record<Tab, number> {
  const counts: Record<Tab, number> = {
    all: 0,
    remote: 0,
    'full-time': 0,
    'part-time': 0,
    internship: 0,
  };
  for (const job of jobs) {
    if (variant === 'remote' && !isRemoteJob(job)) continue;
    counts.all += 1;
    if (tabMatches(job, 'remote')) counts.remote += 1;
    if (tabMatches(job, 'full-time')) counts['full-time'] += 1;
    if (tabMatches(job, 'part-time')) counts['part-time'] += 1;
    if (tabMatches(job, 'internship')) counts.internship += 1;
  }
  return counts;
}

/** Angka feed untuk seksi kepercayaan, dihitung dari lowongan yang benar-benar dimuat. */
export interface FeedStats {
  total: number;
  onsite: number;
  remote: number;
  withSalary: number;
  sources: number;
  checked: number;
}

export function countFeedStats(
  jobs: HunterJob[],
  variant: JobListVariant = 'all',
): FeedStats {
  const pool = variant === 'remote' ? jobs.filter(isRemoteJob) : jobs;
  return {
    total: pool.length,
    onsite: pool.filter((job) => !isRemoteJob(job)).length,
    remote: pool.filter(isRemoteJob).length,
    withSalary: pool.filter((job) => job.salary !== null).length,
    sources: new Set(pool.map((job) => siteName(job.site))).size,
    checked: pool.filter((job) => job.lastChecked !== '').length,
  };
}

/**
 * Filter syarat dari teks deskripsi saja, bukan judul. Hanya frasa jelas
 * yang lolos. Teks yang juga mensyaratkan pengalaman atau pendidikan
 * tidak lolos, karena keterangannya bertentangan atau tidak jelas.
 */
const EXPERIENCE_REQUIRED =
  /\b(minimal|minimum|at least|pengalaman( kerja)?|experience( of)?|berpengalaman)\b[^.\n]{0,24}\b[1-9]\d*\s*(tahun|years?)\b|\b[1-9]\d*\s*(\+|[-–]\s*\d+)\s*(tahun|years?)\b[^.\n]{0,24}\b(pengalaman|experience)\b|(?<!no )(?<!not )(?<!tanpa )\b(pengalaman|experience)( kerja)? (wajib|diperlukan|dibutuhkan|required)\b|\bsenior\b|\bfresh graduates?\b[^.\n]{0,24}\b(tidak|bukan|no|not)\b/i;

export function noExperienceText(job: HunterJob): boolean {
  const text = job.description ?? '';
  if (!text.trim() || EXPERIENCE_REQUIRED.test(text)) return false;
  return (
    /\btanpa pengalaman\b/i.test(text) ||
    /\btidak (membutuhkan|memerlukan|perlu|mensyaratkan|diperlukan|dibutuhkan) pengalaman\b/i.test(
      text,
    ) ||
    /\bpengalaman (kerja )?(tidak|bukan) (diperlukan|dibutuhkan|wajib|syarat)\b/i.test(
      text,
    ) ||
    /\bno (prior )?experience (is )?(required|needed|necessary)\b/i.test(
      text,
    ) ||
    /\bexperience (is )?not required\b/i.test(text) ||
    /\bwithout (prior )?experience\b/i.test(text) ||
    /\b(fresh graduates?|lulusan baru)\b[^.\n]{0,32}\b(dipersilakan|diterima|welcome|boleh melamar|bisa melamar)\b/i.test(
      text,
    ) ||
    /\b(terbuka|open) (untuk|for) (fresh graduates?|lulusan baru)\b/i.test(
      text,
    ) ||
    /\b(pengalaman|experience)\s*0\s*(tahun|years?)\b/i.test(text) ||
    /\b0\s*(tahun|years?) (pengalaman|experience)\b/i.test(text)
  );
}

const EDUCATION_REQUIRED =
  /\b(minimal|minimum|lulusan|pendidikan( terakhir)?|education)\b[^.\n]{0,20}\b(sma|smk|s1|s2|s3|d1|d2|d3|d4|sarjana|bachelor|diploma|ijazah)\b|\bijazah\s+(sma|smk|s1|s2|d3|d4)\b|\b(memiliki|punya|with) gelar sarjana\b|\bbachelor'?s degree (is )?(required|must)\b|\b(ijazah|gelar|pendidikan) (wajib|diperlukan|dibutuhkan|required)\b/i;

export function noDegreeText(job: HunterJob): boolean {
  const text = job.description ?? '';
  if (!text.trim() || EDUCATION_REQUIRED.test(text)) return false;
  return (
    /\btanpa (ijazah|gelar|syarat pendidikan)\b/i.test(text) ||
    /\btidak (membutuhkan|memerlukan|perlu|mensyaratkan|diperlukan|dibutuhkan) (ijazah|gelar|pendidikan)\b/i.test(
      text,
    ) ||
    /\b(ijazah|gelar) (tidak|bukan) (diperlukan|dibutuhkan|wajib|syarat)\b/i.test(
      text,
    ) ||
    /\bno (degree|diploma) (is )?(required|needed|necessary)\b/i.test(text) ||
    /\b(degree|diploma) (is )?not required\b/i.test(text) ||
    /\bno education(al)? requirement\b/i.test(text) ||
    /\b(tanpa pendidikan formal|no formal education( is)?( required)?)\b/i.test(
      text,
    )
  );
}

/** Jumlah per sumber, terbanyak dulu. Halaman remote hanya menghitung yang remote. */
export function countSources(
  jobs: HunterJob[],
  variant: JobListVariant = 'all',
): [string, number][] {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    if (variant === 'remote' && !isRemoteJob(job)) continue;
    const name = siteName(job.site);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Gaji bulanan IDR minimal: hanya gaji IDR per bulan yang dibandingkan.
 * Mata uang lain tidak dikonversi, supaya tidak ada kurs karangan.
 */
export function salaryAtLeastIdr(job: HunterJob, minimum: number): boolean {
  const salary = job.salary;
  if (!salary || salary.currency !== 'IDR' || salary.interval !== 'month')
    return false;
  const top = salary.maxAmount ?? salary.minAmount;
  return top !== null && top >= minimum;
}

export type RemoteScope = 'mana-saja' | 'satu-negara' | 'tidak-disebut';

const REMOTE_RESTRICTION =
  /\b(must|required to|need to) (be )?(based|located|reside|living) in\b|\b(based|located) in [A-Z][a-z]+ only\b|\bonly (for )?(candidates|applicants|residents) (in|from|based)\b|\b(residents?|citizens?) of [A-Z]|\bremote \(?(us|usa|united states|canada|uk|united kingdom|europe) only\b|\bkhusus (domisili|berdomisili|warga)\b|\bwajib (ber)?domisili\b|\bdomisili (di )?[A-Z]/i;
const REMOTE_WORLDWIDE =
  /\b(worldwide|everywhere|globally|work from anywhere|remote[- ]first,? (global|worldwide)|anywhere in the world)\b/i;
const REMOTE_ASIA = /\b(apac|asia[- ]pacific|southeast asia|asia tenggara)\b/i;

/**
 * Jangkauan remote dari lokasi dan deskripsi feed, bukan karangan.
 * Restriksi domisili di deskripsi menang atas label lokasi. Lokasi
 * worldwide, everywhere, global, atau Asia berarti bisa dari Indonesia.
 * Lokasi tempat spesifik berarti remote terbatas satu negara itu.
 * Lokasi hanya "Remote" atau kosong tanpa keterangan deskripsi masuk
 * tidak-disebut, tidak dipaksa ke kategori mana pun.
 */
export function remoteScope(job: HunterJob): RemoteScope {
  if (!isRemoteJob(job)) return 'tidak-disebut';
  const location = (job.location ?? '').trim();
  const description = job.description ?? '';
  if (REMOTE_RESTRICTION.test(description)) return 'satu-negara';
  if (/\b(worldwide|everywhere|global)\b/i.test(location)) return 'mana-saja';
  if (/^asia\b/i.test(location)) return 'mana-saja';
  if (REMOTE_WORLDWIDE.test(description)) return 'mana-saja';
  if (REMOTE_ASIA.test(description) && !location) return 'mana-saja';
  const place = location
    .replace(/\(?\b(remote|jarak jauh|dari rumah|wfh)\b\)?/gi, '')
    .replace(/[(),]/g, ' ')
    .trim();
  if (place) return 'satu-negara';
  if (REMOTE_ASIA.test(description)) return 'mana-saja';
  return 'tidak-disebut';
}

export interface JobFilterInput {
  view: View;
  saved: Set<string>;
  query: string;
  locationFilter: string;
  typeFilter: string;
  experienceFilter: string;
  sourceFilter: string;
  salaryFilter?: string;
  /** 'tanpa-pengalaman' atau 'tanpa-ijazah', dari teks deskripsi saja. */
  requirementFilter?: string;
  /** 'mana-saja' atau 'satu-negara', jangkauan remote dari teks feed. */
  remoteScopeFilter?: string;
  /** URL lowongan yang dilacak statusnya, untuk view Lamaran Saya. */
  tracked?: Set<string>;
  tab: Tab;
  sort: Sort;
  /** Halaman remote hanya menampilkan lowongan remote, tab apa pun. */
  variant?: JobListVariant;
}

/**
 * Satu filter untuk semua view: saring lalu urutkan. Dipisah dari komponen
 * supaya aturannya bisa dites tanpa me-render halaman.
 */
export function filterAndSortJobs(
  jobs: HunterJob[],
  input: JobFilterInput,
  scores: Map<string, KeywordMatch>,
): HunterJob[] {
  const q = input.query.trim().toLowerCase();
  const list = jobs.filter((job) => {
    if (input.variant === 'remote' && !isRemoteJob(job)) return false;
    if (
      input.view === 'applications' &&
      !(input.tracked?.has(job.jobUrl) || input.saved.has(job.jobUrl))
    )
      return false;
    if (input.view === 'saved' && !input.saved.has(job.jobUrl)) return false;
    if (
      input.view === 'recommended' &&
      typeof scores.get(job.jobUrl)?.score !== 'number'
    )
      return false;
    if (
      q &&
      !(job.title + ' ' + job.company + ' ' + job.location)
        .toLowerCase()
        .includes(q)
    )
      return false;
    if (input.locationFilter === 'remote' && !isRemoteJob(job)) return false;
    if (input.locationFilter === 'onsite' && isRemoteJob(job)) return false;
    const type = normalizedType(job);
    if (input.typeFilter === 'full-time' && type !== 'full-time') return false;
    if (input.typeFilter === 'part-time' && type !== 'part-time') return false;
    if (input.typeFilter === 'contract' && type !== 'contract') return false;
    if (input.typeFilter === 'internship' && type !== 'internship')
      return false;
    if (
      input.experienceFilter &&
      experienceBand(job) !== input.experienceFilter
    )
      return false;
    if (input.sourceFilter && job.site.toLowerCase() !== input.sourceFilter)
      return false;
    if (input.salaryFilter === 'ada' && !job.salary) return false;
    if (input.salaryFilter === 'idr5' && !salaryAtLeastIdr(job, 5_000_000))
      return false;
    if (input.salaryFilter === 'idr10' && !salaryAtLeastIdr(job, 10_000_000))
      return false;
    if (
      input.requirementFilter === 'tanpa-pengalaman' &&
      !noExperienceText(job)
    )
      return false;
    if (input.requirementFilter === 'tanpa-ijazah' && !noDegreeText(job))
      return false;
    if (input.remoteScopeFilter && remoteScope(job) !== input.remoteScopeFilter)
      return false;
    if (!tabMatches(job, input.tab)) return false;
    return true;
  });
  if (input.sort === 'newest')
    return [...list].sort((a, b) => postedTime(b) - postedTime(a));
  if (input.sort === 'title')
    return [...list].sort((a, b) => a.title.localeCompare(b.title));
  // Paling relevan: skor tertinggi dulu, yang tanpa skor tetap di urutan hunter.
  return [...list].sort((a, b) => {
    const sa = scores.get(a.jobUrl)?.score;
    const sb = scores.get(b.jobUrl)?.score;
    if (sa === undefined || sa === null)
      return sb === undefined || sb === null ? 0 : 1;
    if (sb === undefined || sb === null) return -1;
    return sb - sa;
  });
}
