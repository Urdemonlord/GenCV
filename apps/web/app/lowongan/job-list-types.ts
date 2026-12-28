import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { KeywordMatch } from '@/lib/cv/analysis/keywords';
import type { HunterJob } from '@/lib/cv/hunter';
import type { CV } from '@/lib/cv/model';
import type { CvSummary } from '@/lib/cv/storage';
import type { HunterParseResult } from '@/lib/cv/hunter';
import type { FeedStats } from './job-filters';

export type Tab = 'all' | 'remote' | 'full-time' | 'part-time' | 'internship';
export type Sort = 'relevant' | 'newest' | 'title';
export type View = 'all' | 'recommended' | 'saved' | 'applications';
export type ExperienceBand = 'entry' | '1-3' | '2-5' | 'senior';

/** Halaman portal: semua lowongan (/lowongan) atau hanya remote (/lowongan/remote). */
export type JobListVariant = 'all' | 'remote';

export const SAVED_KEY = 'gencv:saved-jobs';

/** Jumlah kartu yang tampil di awal dan tiap klik "Muat lebih banyak". */
export const PAGE_SIZE = 12;

export const HERO_COPY: Record<
  JobListVariant,
  { eyebrow: string; title: string; bar: string; lead: string }
> = {
  all: {
    eyebrow: 'Portal Karier & Peluang Kerja',
    title: 'Temukan peluang kerja yang sesuai',
    bar: 'dengan profilmu.',
    lead: 'Jelajahi lowongan dari berbagai sumber, dapatkan rekomendasi yang relevan, dan persiapkan CV untuk langkah karier berikutnya.',
  },
  remote: {
    eyebrow: 'Lowongan Remote',
    title: 'Lowongan kerja remote,',
    bar: 'dari mana saja.',
    lead: 'Lowongan kerja remote dari LinkedIn, Indeed, dan Glassdoor, diperbarui tiap hari. Cek kecocokannya dengan CV-mu, lalu buat CV khusus untuk tiap lowongan.',
  },
};

export const TAB_LABELS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'remote', label: 'Remote' },
  { id: 'full-time', label: 'Full-time' },
  { id: 'part-time', label: 'Part-time' },
  { id: 'internship', label: 'Magang' },
];

export const EXPERIENCE_OPTIONS: { id: ExperienceBand; label: string }[] = [
  { id: 'entry', label: 'Entry level' },
  { id: '1-3', label: '1–3 tahun' },
  { id: '2-5', label: '2–5 tahun' },
  { id: 'senior', label: 'Senior' },
];

/** Semua state filter/tab/sort/view + limit, dimiliki hook useJobFilters. */
export interface JobFilters {
  query: string;
  setQuery: (value: string) => void;
  locationFilter: string;
  setLocationFilter: (value: string) => void;
  typeFilter: string;
  setTypeFilter: (value: string) => void;
  experienceFilter: string;
  setExperienceFilter: (value: string) => void;
  sourceFilter: string;
  setSourceFilter: (value: string) => void;
  salaryFilter: string;
  setSalaryFilter: (value: string) => void;
  requirementFilter: string;
  setRequirementFilter: (value: string) => void;
  remoteScopeFilter: string;
  setRemoteScopeFilter: (value: string) => void;
  tab: Tab;
  setTab: (tab: Tab) => void;
  sort: Sort;
  setSort: (sort: Sort) => void;
  view: View;
  setView: (view: View) => void;
  limit: number;
  setLimit: Dispatch<SetStateAction<number>>;
  initialTab: Tab;
  resetFilters: () => void;
  filtersActive: boolean;
}

/** Feed lowongan, dimiliki hook useJobFeed. */
export interface JobFeed {
  jobs: HunterJob[] | null;
  skipped: number;
  feedState: 'loading' | 'loaded' | 'failed';
  feedSource: 'otomatis' | 'manual';
  /** True bila seluruh feed sudah ada di browser, bukan hanya potongan awal dari server. */
  complete: boolean;
  /**
   * True bila pengambilan feed lengkap di latar gagal atau kosong. Daftar
   * yang tampil hanya potongan awal server, pencarian terbatas di situ,
   * dan user diberi tahu plus tombol coba lagi. Tanpa flag ini halaman
   * akan selamanya mengklaim masih memuat.
   */
  backgroundFailed: boolean;
  /** Ambil ulang feed lengkap di latar setelah gagal. */
  retryBackground: () => void;
  /** Jumlah tab/sumber dari server untuk seluruh feed, dipakai sampai feed lengkap tiba. */
  serverCounts: {
    tabCounts: Record<Tab, number>;
    sourceCounts: [string, number][];
    stats: FeedStats;
  } | null;
  loadFeed: () => void;
  importFile: (file: File | undefined) => void;
  fileInput: RefObject<HTMLInputElement | null>;
}

/**
 * Potongan feed yang dirender server: 24 lowongan pertama saja, supaya HTML
 * awal tidak membawa 569 deskripsi penuh. Browser mengambil sisanya di latar.
 * Jumlah tab/sumber tetap dihitung server dari seluruh feed.
 */
export interface InitialFeed {
  jobs: HunterJob[];
  skipped: number;
  tabCounts: Record<Tab, number>;
  sourceCounts: [string, number][];
  /** Angka seluruh feed dari server untuk seksi kepercayaan. */
  stats: FeedStats;
}

/** Lowongan tersimpan di perangkat ini, dimiliki hook useSavedJobs. */
export interface SavedJobs {
  saved: Set<string>;
  toggleSaved: (jobUrl: string) => void;
}

/** CV dasar + skor Job Match, dimiliki hook useBaseCv / useJobScores. */
export interface JobMatch {
  bases: CvSummary[];
  baseId: string | null;
  setBaseId: (id: string) => void;
  baseDoc: CV | null;
  scores: Map<string, KeywordMatch>;
  bestMatch: { job: HunterJob; result: KeywordMatch; score: number } | null;
}

export type { HunterParseResult };
