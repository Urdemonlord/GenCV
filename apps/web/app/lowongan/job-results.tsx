'use client';

import type { HunterJob } from '@/lib/cv/hunter';
import { JobCard } from './job-card';
import { JobTabs } from './job-tabs';
import { JobResultsHeader } from './job-results-header';
import {
  JobApplicationsPanel,
  JobEmptyResults,
  JobFeedFailed,
  JobLoadingSkeleton,
} from './job-result-states';
import {
  type JobFeed,
  type JobFilters,
  type JobMatch,
  type SavedJobs,
  type Tab,
} from './job-list-types';

/**
 * Seksi hasil ala mockup: latar biru, kartu putih. Merangkai tab, header
 * hasil, semua state (memuat / feed gagal / lamaran / kosong), dan daftar
 * kartu + "Muat lebih banyak".
 */
export function JobResults({
  feed,
  filters,
  match,
  savedJobs,
  tabCounts,
  visibleJobs,
  shownJobs,
  onCreateCv,
  onLoadMore,
}: {
  feed: JobFeed;
  filters: JobFilters;
  match: JobMatch;
  savedJobs: SavedJobs;
  tabCounts: Record<Tab, number>;
  visibleJobs: HunterJob[];
  shownJobs: HunterJob[];
  onCreateCv: (job: HunterJob) => void;
  onLoadMore: () => void;
}) {
  const { jobs, feedState } = feed;
  return (
    <section aria-label="Hasil lowongan">
      <JobTabs filters={filters} tabCounts={tabCounts} />

      {jobs === null ? (
        feedState === 'loading' ? (
          <JobLoadingSkeleton />
        ) : (
          <JobFeedFailed
            fileInput={feed.fileInput}
            importFile={feed.importFile}
            loadFeed={feed.loadFeed}
          />
        )
      ) : filters.view === 'applications' ? (
        <JobApplicationsPanel onShowSaved={() => filters.setView('saved')} />
      ) : (
        <>
          <JobResultsHeader
            filters={filters}
            match={match}
            shownCount={shownJobs.length}
            visibleCount={visibleJobs.length}
            skipped={feed.skipped}
            feedSource={feed.feedSource}
            onBackToAutoFeed={feed.loadFeed}
          />

          {shownJobs.length === 0 ? (
            <JobEmptyResults
              view={filters.view}
              hasBaseDoc={!!match.baseDoc}
              onShowAll={() => filters.setView('all')}
              onResetFilters={filters.resetFilters}
            />
          ) : (
            <>
              <ul className="mt-4 grid gap-[11px]" aria-live="polite">
                {shownJobs.map((job) => (
                  <JobCard
                    key={job.jobUrl}
                    job={job}
                    score={match.scores.get(job.jobUrl)?.score}
                    match={match.scores.get(job.jobUrl)}
                    onCreateCv={onCreateCv}
                    saved={{
                      isSaved: savedJobs.saved.has(job.jobUrl),
                      onToggle: () => savedJobs.toggleSaved(job.jobUrl),
                    }}
                  />
                ))}
              </ul>
              {!feed.complete && visibleJobs.length <= shownJobs.length && (
                <p
                  className="mt-5 text-center text-sm text-white/80"
                  role="status"
                >
                  Memuat semua lowongan…
                </p>
              )}
              {visibleJobs.length > shownJobs.length && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={onLoadMore}
                    className="rounded-[13px] bg-brand-accent px-5 py-2.5 text-sm font-extrabold text-primary transition hover:brightness-105"
                  >
                    Muat lebih banyak
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
