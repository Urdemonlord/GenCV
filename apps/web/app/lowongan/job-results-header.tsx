'use client';

import { btnGhostLight } from './job-list-styles';
import type { JobFilters, JobMatch } from './job-list-types';

/** Baris jumlah hasil + reset filter + pilih CV dasar. */
export function JobResultsHeader({
  filters,
  match,
  shownCount,
  visibleCount,
  skipped,
  feedSource,
  onBackToAutoFeed,
}: {
  filters: JobFilters;
  match: JobMatch;
  shownCount: number;
  visibleCount: number;
  skipped: number;
  feedSource: 'otomatis' | 'manual';
  onBackToAutoFeed: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <p className="text-[13px] text-white/80" aria-live="polite">
        <strong className="text-white">
          Menampilkan {shownCount} dari {visibleCount} lowongan
        </strong>
        {skipped > 0 ? `, ${skipped} entri tidak valid dilewati` : ''}
        {feedSource === 'otomatis'
          ? ' — dimuat otomatis dari hunter (diperbarui tiap pagi).'
          : ' — dari file yang kamu impor.'}
      </p>
      {feedSource === 'manual' && (
        <button
          type="button"
          onClick={onBackToAutoFeed}
          className={btnGhostLight}
        >
          Kembali ke feed otomatis
        </button>
      )}
      {filters.filtersActive && (
        <button
          type="button"
          onClick={filters.resetFilters}
          className={btnGhostLight}
        >
          Reset filter
        </button>
      )}
      {match.bases.length > 0 && (
        <label className="flex w-full min-w-0 items-center gap-2 text-sm text-white/80 sm:ml-auto sm:w-auto">
          <span className="shrink-0 whitespace-nowrap">CV dasar</span>
          <select
            value={match.baseId ?? ''}
            onChange={(e) => match.setBaseId(e.target.value)}
            className="min-h-11 min-w-0 flex-1 truncate rounded-lg border border-white/40 bg-transparent px-2 py-1.5 text-white sm:flex-none sm:max-w-[300px] [&>option]:bg-white [&>option]:text-foreground"
          >
            <option value="">CV kosong</option>
            {match.bases.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title || doc.headline || doc.name || 'CV tanpa judul'}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
