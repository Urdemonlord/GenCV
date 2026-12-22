import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import { countFeedStats, countSources, countTabs } from './job-filters';
import { isRemoteJob } from './job-meta';
import type { InitialFeed, JobListVariant } from './job-list-types';

/** Lowongan pertama yang dirender server; sisanya diambil browser di latar. */
export const INITIAL_JOBS = 24;

/**
 * Potongan awal feed untuk HTML server. Mengirim seluruh feed berarti HTML
 * /lowongan membawa 569 deskripsi penuh (terukur 2,07 MB pada 2026-12-16).
 * Di sini hanya 24 pertama yang ikut, jumlah tab/sumber tetap dari seluruh
 * feed, dan browser melengkapinya lewat useJobFeed.
 */
export async function fetchInitialFeed(
  variant: JobListVariant,
): Promise<InitialFeed | null> {
  const feed = await fetchHunterFeed();
  if (!feed) return null;
  const pool = variant === 'remote' ? feed.jobs.filter(isRemoteJob) : feed.jobs;
  return {
    jobs: pool.slice(0, INITIAL_JOBS),
    skipped: feed.skipped,
    tabCounts: countTabs(feed.jobs, variant),
    sourceCounts: countSources(feed.jobs, variant),
    stats: countFeedStats(feed.jobs, variant),
  };
}
