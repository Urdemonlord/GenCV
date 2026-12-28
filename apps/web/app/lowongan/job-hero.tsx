'use client';

import Link from 'next/link';
import {
  BarChart3,
  Briefcase,
  ChevronDown,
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

const filterSelectClass =
  'w-full appearance-none bg-transparent py-3 text-[13px] font-extrabold text-primary outline-none sm:py-3.5 sm:text-sm [&>option]:bg-white [&>option]:text-foreground';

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
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:underline"
                >
                  ← Lihat semua lowongan
                </Link>
              ) : (
                <Link
                  href="/lowongan/remote"
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:underline"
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
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter cara kerja</span>
            <select
              value={filters.locationFilter}
              onChange={(e) => filters.setLocationFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Cara Kerja: Semua</option>
              <option value="remote">Remote</option>
              <option value="onsite">Onsite</option>
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <Globe2 className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter jangkauan remote</span>
            <select
              value={filters.remoteScopeFilter}
              onChange={(e) => filters.setRemoteScopeFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Remote: Semua jangkauan</option>
              <option value="mana-saja">Remote dari mana saja</option>
              <option value="satu-negara">Remote satu negara saja</option>
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <Briefcase className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter tipe kerja</span>
            <select
              value={filters.typeFilter}
              onChange={(e) => filters.setTypeFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Tipe Kerja</option>
              <option value="full-time">Full-time</option>
              <option value="part-time">Part-time</option>
              <option value="contract">Contract</option>
              <option value="internship">Magang</option>
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <BarChart3 className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter pengalaman</span>
            <select
              value={filters.experienceFilter}
              onChange={(e) => filters.setExperienceFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Pengalaman</option>
              {EXPERIENCE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <Layers className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter sumber</span>
            <select
              value={filters.sourceFilter}
              onChange={(e) => filters.setSourceFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Sumber</option>
              {sourceCounts.map(([name]) => (
                <option key={name} value={name.toLowerCase()}>
                  {name}
                </option>
              ))}
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <Wallet className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter gaji</span>
            <select
              value={filters.salaryFilter}
              onChange={(e) => filters.setSalaryFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Gaji</option>
              <option value="ada">Ada gaji</option>
              <option value="idr5">IDR 5 juta per bulan ke atas</option>
              <option value="idr10">IDR 10 juta per bulan ke atas</option>
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
          <label className="flex min-h-[46px] items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-xs font-extrabold text-primary sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]">
            <ListChecks className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter syarat</span>
            <select
              value={filters.requirementFilter}
              onChange={(e) => filters.setRequirementFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">Syarat: Semua</option>
              <option value="tanpa-pengalaman">Tanpa pengalaman</option>
              <option value="tanpa-ijazah">Tanpa ijazah</option>
            </select>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </label>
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
