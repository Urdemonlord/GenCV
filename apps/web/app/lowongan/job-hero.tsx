'use client';

import Link from 'next/link';
import {
  BarChart3,
  Briefcase,
  Layers,
  ListChecks,
  Globe2,
  MapPin,
  Search,
  Wallet,
} from 'lucide-react';
import { HeroArt } from '../components/landing/hero-art';
import {
  HERO_TITLE_BAR,
  HERO_TITLE_DISPLAY,
} from '../components/landing/page-hero';
import {
  EXPERIENCE_OPTIONS,
  HERO_COPY,
  type JobFilters,
  type JobListVariant,
} from './job-list-types';
import { FilterSelect } from './filter-select';

/** Hero portal ala mockup Ayo Kerja: seksi kuning, headline, megaphone. */
export function JobHero({
  variant,
  filters,
  sourceCounts,
}: {
  variant: JobListVariant;
  filters: JobFilters;
  sourceCounts: [string, number][];
}) {
  const hero = HERO_COPY[variant];
  return (
    <section className="bg-brand-accent text-foreground">
      <div className="mx-auto max-w-[1440px] px-4 py-8 lg:py-10">
        <div className="grid items-center gap-8 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            <p className="flex items-center gap-2.5 text-[13px] font-black uppercase tracking-[0.045em] text-primary">
              <span
                aria-hidden="true"
                className="inline-block size-2.5 rounded-[3px] bg-primary"
              />
              {hero.eyebrow}
            </p>
            <h1 className={HERO_TITLE_DISPLAY}>
              <span className="block">{hero.title}</span>
              <span className={HERO_TITLE_BAR}>{hero.bar}</span>
            </h1>
            <p className="mt-4 max-w-[620px] text-base font-medium leading-[1.55] text-foreground-soft">
              {hero.lead}
            </p>
            <p className="mt-3 text-sm font-bold text-primary">
              {variant === 'remote' ? (
                <Link
                  href="/lowongan"
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  ← Lihat semua lowongan
                </Link>
              ) : (
                <Link
                  href="/lowongan/remote"
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  Lihat lowongan remote →
                </Link>
              )}
            </p>
          </div>
          <HeroArt />
        </div>

        {/* Search + filter di dalam hero, seperti mockup. */}
        <form
          className="mt-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-[minmax(250px,1.65fr)_repeat(4,minmax(120px,auto))]"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className="col-span-2 flex min-w-0 items-center gap-2.5 rounded-[14px] border-[1.5px] border-primary bg-white py-1.5 pl-4 pr-1.5 lg:col-span-1">
            <Search
              className="size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span className="sr-only">Cari posisi, perusahaan, atau skill</span>
            <input
              type="search"
              value={filters.query}
              onChange={(e) => filters.setQuery(e.target.value)}
              placeholder="Cari posisi, perusahaan, atau skill..."
              className="w-full min-w-0 bg-transparent px-1 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              className="h-11 shrink-0 rounded-[13px] bg-primary px-5 text-sm font-extrabold text-white transition hover:bg-primary-strong"
            >
              Cari
            </button>
          </label>
          <FilterSelect
            ariaLabel="Filter cara kerja"
            value={filters.locationFilter}
            onChange={filters.setLocationFilter}
            icon={<MapPin className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              {
                value: '',
                label: 'Semua cara kerja',
                shortLabel: 'Kerja: Semua',
              },
              { value: 'remote', label: 'Remote' },
              { value: 'onsite', label: 'Onsite' },
            ]}
          />
          <FilterSelect
            ariaLabel="Filter jangkauan remote"
            value={filters.remoteScopeFilter}
            onChange={filters.setRemoteScopeFilter}
            icon={<Globe2 className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              {
                value: '',
                label: 'Remote: semua jangkauan',
                shortLabel: 'Remote: Semua',
              },
              {
                value: 'mana-saja',
                label: 'Remote dari mana saja',
                shortLabel: 'Mana saja',
              },
              {
                value: 'satu-negara',
                label: 'Remote satu negara saja',
                shortLabel: '1 negara',
              },
            ]}
          />
          <FilterSelect
            ariaLabel="Filter tipe kerja"
            value={filters.typeFilter}
            onChange={filters.setTypeFilter}
            icon={<Briefcase className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              {
                value: '',
                label: 'Semua tipe kerja',
                shortLabel: 'Tipe kerja',
              },
              { value: 'full-time', label: 'Full-time' },
              { value: 'part-time', label: 'Part-time' },
              { value: 'contract', label: 'Contract' },
              { value: 'internship', label: 'Magang' },
            ]}
          />
          <FilterSelect
            ariaLabel="Filter pengalaman"
            value={filters.experienceFilter}
            onChange={filters.setExperienceFilter}
            icon={<BarChart3 className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              {
                value: '',
                label: 'Semua pengalaman',
                shortLabel: 'Pengalaman',
              },
              ...EXPERIENCE_OPTIONS.map((opt) => ({
                value: opt.id,
                label: opt.label,
              })),
            ]}
          />
          <FilterSelect
            ariaLabel="Filter sumber"
            value={filters.sourceFilter}
            onChange={filters.setSourceFilter}
            icon={<Layers className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              { value: '', label: 'Semua sumber', shortLabel: 'Sumber' },
              ...sourceCounts.map(([name]) => ({
                value: name.toLowerCase(),
                label: name,
              })),
            ]}
          />
          <FilterSelect
            ariaLabel="Filter gaji"
            value={filters.salaryFilter}
            onChange={filters.setSalaryFilter}
            icon={<Wallet className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              { value: '', label: 'Semua gaji' },
              { value: 'ada', label: 'Ada gaji' },
              { value: 'idr5', label: '5 juta ke atas' },
              { value: 'idr10', label: '10 juta ke atas' },
            ]}
          />
          <FilterSelect
            ariaLabel="Filter syarat"
            value={filters.requirementFilter}
            onChange={filters.setRequirementFilter}
            icon={<ListChecks className="size-4 shrink-0" aria-hidden="true" />}
            options={[
              { value: '', label: 'Semua syarat', shortLabel: 'Syarat: Semua' },
              {
                value: 'tanpa-pengalaman',
                label: 'Tanpa pengalaman',
                shortLabel: 'Pemula',
              },
              { value: 'tanpa-ijazah', label: 'Tanpa ijazah' },
            ]}
          />
        </form>
        {filters.experienceFilter && (
          <p className="mt-3 text-xs font-semibold text-primary/80">
            Filter pengalaman dicocokkan dari teks lowongan (perkiraan, bukan
            data resmi sumber).
          </p>
        )}
        {filters.remoteScopeFilter && (
          <p className="mt-3 text-xs font-semibold text-primary/80">
            Jangkauan remote dibaca dari lokasi dan deskripsi lowongan. Remote
            dari mana saja berarti worldwide atau Asia. Yang tidak disebut
            jangkauannya tidak ditampilkan di filter ini.
          </p>
        )}
        {filters.requirementFilter && (
          <p className="mt-3 text-xs font-semibold text-primary/80">
            Filter{' '}
            {filters.requirementFilter === 'tanpa-ijazah'
              ? 'Tanpa ijazah'
              : 'Tanpa pengalaman'}{' '}
            berdasarkan teks deskripsi lowongan saja. Lowongan tanpa keterangan
            jelas di deskripsinya tidak ditampilkan.
          </p>
        )}
      </div>
    </section>
  );
}
