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

export interface JobFilterInput {
  view: View;
  saved: Set<string>;
  query: string;
  locationFilter: string;
  typeFilter: string;
  experienceFilter: string;
  sourceFilter: string;
  salaryFilter?: string;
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
    if (
      input.locationFilter === 'indonesia' &&
      !job.location.toLowerCase().includes('indonesia')
    )
      return false;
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
