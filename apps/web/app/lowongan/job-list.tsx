'use client';

import { useMemo } from 'react';
import {
  countFeedStats,
  countSources,
  countTabs,
  filterAndSortJobs,
} from './job-filters';
import { JobHero } from './job-hero';
import { JobTrust } from './job-trust';
import { JobSidebar } from './job-sidebar';
import { JobResults } from './job-results';
import { JobMatchBanner } from './job-result-states';
import { useBaseCv } from './use-base-cv';
import { useCreateCv } from './use-create-cv';
import { useJobFeed } from './use-job-feed';
import { useJobFilters } from './use-job-filters';
import { useJobScores } from './use-job-scores';
import { useSavedJobs } from './use-saved-jobs';
import { useApplications } from './use-applications';
import { trackedApplicationUrls } from './applications';
import {
  PAGE_SIZE,
  type InitialFeed,
  type JobListVariant,
} from './job-list-types';

/**
 * Portal lowongan Ayo Kerja — dibuat semirip mungkin dengan mockup design.md /
 * index.html (token brand-accent kuning + primary biru royal: hero kuning, seksi hasil
 * biru, kartu putih, badge kuning, sidebar sumber, tab berjumlah).
 *
 * Yang tetap jujur dan TIDAK meniru angka mockup:
 * - Jumlah tab dan sumber dihitung dari feed yang nyata. Angka mockup
 *   (27.842, 12,4k, dst.) tidak pernah dipakai.
 * - Badge % cocok dihitung sungguhan dari kata kunci teks lowongan
 *   (deskripsi bila ada, judul bila tidak) vs CV dasar, pakai matchKeywords
 *   yang sama dengan Job Match editor. Tanpa CV dasar, kartu menampilkan
 *   ajakan "Lengkapi profil untuk Job Match", bukan persentase karangan.
 * - Tidak ada verifikasi perusahaan atau gaji: feed tidak membawa data itu,
 *   jadi tidak ditampilkan.
 * - Filter Pengalaman adalah perkiraan dari teks lowongan (judul +
 *   deskripsi), karena feed tidak membawa field pengalaman. Polanya
 *   didokumentasikan di experienceBand; kartu tidak pernah menampilkan
 *   pengalaman hasil perkiraan ini.
 * - Tombol utama "Buat CV & Lamar ↗" (membuat CV dari lowongan, bukan
 *   mengirim lamaran — Ayo Kerja tidak mengirim lamaran) dan "Lihat Detail"
 *   membuka halaman detail internal. Lamar tetap di sumber aslinya.
 * - "Lamaran Saya" menampilkan lowongan berstatus lamaran atau tersimpan.
 *   Status disimpan di perangkat ini.
 *
 * "Tersimpan" disimpan di perangkat ini (localStorage), seperti CV — bukan
 * di akun, jadi tidak butuh login dan tidak hilang saat keluar.
 *
 * Struktur file (finding Pakem 007: dulu satu fungsi 744 baris):
 * - job-list-types.ts — tipe + konstanta portal
 * - job-filters.ts — filter/urut/hitung murni (bisa dites tanpa render)
 * - use-job-*.ts — satu hook per tanggung jawab (filter, feed, tersimpan,
 *   CV dasar, skor, buat CV)
 * - job-hero.tsx, job-sidebar.tsx, job-tabs.tsx, job-results*.tsx —
 *   satu komponen per seksi render
 * JobList di sini hanya merangkai semuanya.
 */

export function JobList({
  syncConfigured,
  initialFeed,
  variant = 'all',
}: {
  syncConfigured: boolean;
  variant?: JobListVariant;
  /** Feed yang sudah diambil server; null bila gagal, lalu browser mencoba sendiri. */
  initialFeed: InitialFeed | null;
}) {
  const filters = useJobFilters(variant);
  const feed = useJobFeed(initialFeed);
  const baseCv = useBaseCv();
  const { scores, bestMatch } = useJobScores(feed.jobs, baseCv.baseDoc);
  const match = { ...baseCv, scores, bestMatch };
  const savedJobs = useSavedJobs();
  const applications = useApplications();
  const createCv = useCreateCv({
    syncConfigured,
    baseId: baseCv.baseId,
    variant,
  });

  // Sampai feed lengkap tiba dari browser, jumlah tab/sumber dari server
  // (dihitung dari seluruh feed) yang benar, bukan dari 24 potongan awal.
  const tabCounts = useMemo(
    () =>
      !feed.complete && feed.serverCounts
        ? feed.serverCounts.tabCounts
        : countTabs(feed.jobs ?? [], variant),
    [feed.jobs, feed.complete, feed.serverCounts, variant],
  );
  const sourceCounts = useMemo(
    () =>
      !feed.complete && feed.serverCounts
        ? feed.serverCounts.sourceCounts
        : countSources(feed.jobs ?? [], variant),
    [feed.jobs, feed.complete, feed.serverCounts, variant],
  );
  // Angka kepercayaan dari feed yang dimuat: server menghitung seluruh
  // feed, browser menghitung ulang setelah feed lengkap tiba. Potongan
  // awal 24 tidak pernah jadi angka.
  const stats = useMemo(
    () =>
      feed.complete && feed.jobs
        ? countFeedStats(feed.jobs, variant)
        : (feed.serverCounts?.stats ?? null),
    [feed.jobs, feed.complete, feed.serverCounts, variant],
  );
  const visibleJobs = useMemo(
    () =>
      filterAndSortJobs(
        feed.jobs ?? [],
        {
          view: filters.view,
          saved: savedJobs.saved,
          query: filters.query,
          locationFilter: filters.locationFilter,
          typeFilter: filters.typeFilter,
          experienceFilter: filters.experienceFilter,
          sourceFilter: filters.sourceFilter,
          salaryFilter: filters.salaryFilter,
          requirementFilter: filters.requirementFilter,
          remoteScopeFilter: filters.remoteScopeFilter,
          tracked: trackedApplicationUrls(applications.applications),
          tab: filters.tab,
          sort: filters.sort,
          variant,
        },
        scores,
      ),
    [
      feed.jobs,
      filters.view,
      savedJobs.saved,
      filters.query,
      filters.locationFilter,
      filters.typeFilter,
      filters.experienceFilter,
      filters.sourceFilter,
      filters.salaryFilter,
      filters.requirementFilter,
      filters.remoteScopeFilter,
      applications.applications,
      filters.tab,
      filters.sort,
      scores,
      variant,
    ],
  );
  const shownJobs = visibleJobs.slice(0, filters.limit);

  return (
    <>
      <JobHero
        variant={variant}
        filters={filters}
        sourceCounts={sourceCounts}
      />
      <JobTrust stats={stats} variant={variant} />

      {/* Seksi hasil ala mockup: latar biru, kartu putih. */}
      <section className="bg-primary py-7 text-white lg:py-10">
        <div className="mx-auto max-w-[1440px] px-4">
          {feed.jobs !== null && <JobMatchBanner match={match} />}

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <JobSidebar
              filters={filters}
              savedCount={savedJobs.saved.size}
              applicationsCount={
                new Set([
                  ...trackedApplicationUrls(applications.applications),
                  ...savedJobs.saved,
                ]).size
              }
              sourceCounts={sourceCounts}
            />
            <JobResults
              feed={feed}
              filters={filters}
              match={match}
              savedJobs={savedJobs}
              applications={applications}
              tabCounts={tabCounts}
              visibleJobs={visibleJobs}
              shownJobs={shownJobs}
              onCreateCv={createCv}
              onLoadMore={() => filters.setLimit((n) => n + PAGE_SIZE)}
            />
          </div>
        </div>
      </section>
    </>
  );
}
