'use client';

import { displayStatus } from './applications';
import type { HunterJob } from '@/lib/cv/hunter';
import { JobCard } from './job-card';
import { JobTabs } from './job-tabs';
import { JobResultsHeader } from './job-results-header';
import {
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
  applications,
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
  applications: {
    applications: Map<string, import('./applications').ApplicationStatus>;
    setStatus: (
      jobUrl: string,
      status: import('./applications').ApplicationStatus | '',
    ) => void;
  };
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

          {feed.backgroundFailed && (
            <p
              className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm text-white"
              role="status"
            >
              <span className="min-w-0 flex-1">
                Feed lengkap gagal dimuat. Yang tampil baru sebagian, pencarian
                terbatas di daftar ini.
              </span>
              <button
                type="button"
                onClick={feed.retryBackground}
                className="inline-flex min-h-11 items-center rounded-[13px] bg-brand-accent px-4 py-2 text-sm font-extrabold text-primary transition hover:brightness-105"
              >
                Coba lagi
              </button>
            </p>
          )}

          {shownJobs.length === 0 &&
          !feed.complete &&
          !feed.backgroundFailed ? (
            // Feed lengkap belum tiba: kosong di potongan awal bukan berarti
            // tidak ada hasil. Jangan tampilkan keadaan kosong dulu.
            <p className="mt-6 text-center text-sm text-white/80" role="status">
              Memuat semua lowongan…
            </p>
          ) : shownJobs.length === 0 ? (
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
                    application={{
                      // Satu sumber kebenaran untuk Tersimpan: bookmark.
                      // Status tersimpan mengikuti bookmark, bukan peta status.
                      status: displayStatus(
                        applications.applications.get(job.jobUrl),
                        savedJobs.saved.has(job.jobUrl),
                      ),
                      onChange: (status) => {
                        if (status === 'tersimpan') {
                          applications.setStatus(job.jobUrl, '');
                          if (!savedJobs.saved.has(job.jobUrl))
                            savedJobs.toggleSaved(job.jobUrl);
                        } else {
                          const prev = applications.applications.get(
                            job.jobUrl,
                          );
                          applications.setStatus(job.jobUrl, status);
                          // Kosongkan hanya mencabut bookmark bila yang
                          // tampil sebelumnya memang Tersimpan, bukan
                          // status lamaran seperti Sudah melamar.
                          if (
                            status === '' &&
                            (!prev || prev === 'tersimpan') &&
                            savedJobs.saved.has(job.jobUrl)
                          )
                            savedJobs.toggleSaved(job.jobUrl);
                        }
                      },
                    }}
                  />
                ))}
              </ul>
              {!feed.complete &&
                !feed.backgroundFailed &&
                visibleJobs.length <= shownJobs.length && (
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
                    className="inline-flex min-h-11 items-center rounded-[13px] bg-brand-accent px-5 py-2.5 text-sm font-extrabold text-primary transition hover:brightness-105"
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
