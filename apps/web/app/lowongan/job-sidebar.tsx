'use client';

import { useEffect, useRef } from 'react';
import { Bookmark, Briefcase, Search, Sparkles } from 'lucide-react';
import type { JobFilters, View } from './job-list-types';

const NAV_ITEMS: { id: View; label: string; icon: typeof Search }[] = [
  { id: 'all', label: 'Jelajahi Lowongan', icon: Search },
  { id: 'recommended', label: 'Rekomendasi untukmu', icon: Sparkles },
  { id: 'saved', label: 'Tersimpan', icon: Bookmark },
  { id: 'applications', label: 'Lamaran Saya', icon: Briefcase },
];

/**
 * Sidebar ala mockup: di mobile jadi baris horizontal. Daftar sumber
 * dihitung dari feed yang nyata, bukan angka mockup.
 */
export function JobSidebar({
  filters,
  savedCount,
  applicationsCount = 0,
  sourceCounts,
}: {
  filters: JobFilters;
  savedCount: number;
  applicationsCount?: number;
  sourceCounts: [string, number][];
}) {
  // Baris nav portal di-scroll horizontal di mobile: pastikan item yang
  // aktif selalu terlihat utuh, bukan terpotong di tepi.
  const portalNavButtons = useRef<
    Partial<Record<View, HTMLButtonElement | null>>
  >({});
  useEffect(() => {
    portalNavButtons.current[filters.view]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [filters.view]);

  return (
    <aside
      aria-label="Navigasi portal"
      className="min-w-0 lg:sticky lg:top-[90px]"
    >
      <nav className="flex gap-1 overflow-x-auto scrollbar-hide max-lg:fade-x lg:flex-col lg:overflow-visible">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            ref={(el) => {
              portalNavButtons.current[id] = el;
            }}
            onClick={() => filters.setView(id)}
            aria-current={filters.view === id ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-[12px] px-3 py-3 text-sm font-bold ${
              filters.view === id
                ? 'bg-brand-accent text-primary'
                : 'text-white hover:bg-white/10'
            }`}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            {label}
            {id === 'saved' && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white">
                {savedCount}
              </span>
            )}
            {id === 'applications' && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white">
                {applicationsCount}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="mt-4 hidden lg:block">
        <div className="mx-2 h-px bg-white/30" />
        <p className="px-2.5 pb-2 pt-4 text-xs font-black uppercase tracking-[0.08em] text-white/80">
          Sumber Lowongan
        </p>
        {sourceCounts.map(([name, count]) => {
          const active = filters.sourceFilter === name.toLowerCase();
          return (
            <button
              key={name}
              type="button"
              onClick={() =>
                filters.setSourceFilter(active ? '' : name.toLowerCase())
              }
              aria-pressed={active}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-white hover:bg-white/10"
            >
              <span
                className={`grid size-[17px] shrink-0 place-items-center rounded-[5px] border-[1.5px] text-[12px] font-black ${
                  active
                    ? 'border-brand-accent bg-brand-accent text-primary'
                    : 'border-white text-transparent'
                }`}
              >
                ✓
              </span>
              {name}
              <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white">
                {count}
              </span>
            </button>
          );
        })}
        <p className="px-2.5 pt-3 text-xs leading-relaxed text-white/70">
          Jumlah dihitung dari lowongan yang benar-benar ada di feed saat ini.
        </p>
        <p className="px-2.5 pt-2 text-xs leading-relaxed text-white/70">
          Lowongan tersimpan hanya ada di perangkat ini. Masuk tidak diperlukan,
          dan keluar tidak menghapusnya.
        </p>
      </div>
    </aside>
  );
}
