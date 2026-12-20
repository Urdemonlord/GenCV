'use client';

import { useEffect, useRef } from 'react';
import { TAB_LABELS, type JobFilters, type Tab } from './job-list-types';

/** Tab kategori + sortir ala mockup. */
export function JobTabs({
  filters,
  tabCounts,
}: {
  filters: JobFilters;
  tabCounts: Record<Tab, number>;
}) {
  // Baris tab portal di-scroll horizontal di mobile: pastikan tab yang
  // aktif selalu terlihat utuh, bukan terpotong di tepi.
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  useEffect(() => {
    tabButtons.current[filters.tab]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [filters.tab]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/30">
      <div
        role="tablist"
        aria-label="Kategori lowongan"
        className="flex gap-6 overflow-x-auto scrollbar-hide max-lg:fade-x"
      >
        {TAB_LABELS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            ref={(el) => {
              tabButtons.current[t.id] = el;
            }}
            aria-selected={filters.tab === t.id}
            onClick={() => filters.setTab(t.id)}
            className={`relative whitespace-nowrap pb-[13px] text-[13px] font-extrabold ${
              filters.tab === t.id ? 'text-brand-accent' : 'text-white/85'
            }`}
          >
            {t.label}{' '}
            <strong className="font-semibold opacity-80">
              ({tabCounts[t.id]})
            </strong>
            {filters.tab === t.id && (
              <span className="absolute -bottom-px left-0 right-0 h-1 rounded bg-brand-accent" />
            )}
          </button>
        ))}
      </div>
      <label className="mb-2.5 flex items-center gap-2 whitespace-nowrap text-[13px] font-extrabold text-white">
        Urutkan:
        <select
          value={filters.sort}
          onChange={(e) =>
            filters.setSort(e.target.value as JobFilters['sort'])
          }
          className="min-h-6 bg-transparent outline-none [&>option]:bg-white [&>option]:text-foreground"
        >
          <option value="relevant">Paling nyambung</option>
          <option value="newest">Terbaru</option>
          <option value="title">Nama posisi</option>
        </select>
      </label>
    </div>
  );
}
