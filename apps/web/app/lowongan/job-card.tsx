'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  BadgeCheck,
  BarChart3,
  Bookmark,
  Briefcase,
  MapPin,
  Wallet,
} from 'lucide-react';
import { buttonVariants } from '@/components/ds';
import { jobSlug, salaryLabel, type HunterJob } from '@/lib/cv/hunter';
import { APPLICATION_STATUSES, type ApplicationStatus } from './applications';
import type { KeywordMatch } from '@/lib/cv/analysis/keywords';
import { cn } from '@/lib/cn';
import {
  formatCheckedDate,
  isRemoteJob,
  normalizedType,
  siteName,
  type JobType,
} from './job-meta';

export {
  formatCheckedDate,
  isRemoteJob,
  normalizedType,
  siteName,
  type JobType,
} from './job-meta';

/**
 * Kartu lowongan Ayo Kerja (mockup: kartu putih di seksi biru) dan helper
 * tampilannya. Dipakai /lowongan dan /career-intelligence supaya kedua
 * halaman selalu menampilkan kartu yang sama.
 */

/** Tile monogram perusahaan ala mockup: kuning, biru, atau biru-muda. */
const TILE_COLORS = [
  'bg-brand-accent text-primary',
  'bg-primary text-primary-foreground',
  'bg-surface text-primary',
];

function tileFor(company: string) {
  let hash = 0;
  for (let i = 0; i < company.length; i += 1)
    hash = (hash + company.charCodeAt(i)) % 997;
  return TILE_COLORS[hash % TILE_COLORS.length];
}

/**
 * Logo perusahaan bila feed membawanya, monogram bila tidak ada atau
 * logonya gagal dimuat. Logo dirender di kotak yang sama persis dengan
 * monogram (48px) supaya tata letak kartu tidak berubah.
 */
export function CompanyLogo({ job }: { job: HunterJob }) {
  const [failed, setFailed] = useState(false);
  const tile = tileFor(job.company);
  if (!job.companyLogo || failed) {
    return (
      <span
        aria-hidden="true"
        className={`grid size-12 shrink-0 place-items-center rounded-[11px] font-display text-[24px] font-black ${tile}`}
      >
        {job.company.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-white">
      {/* unoptimized: logo berasal dari banyak host (CDN LinkedIn, Glassdoor,
          dsb.) yang tidak bisa di-whitelist di remotePatterns, dan optimasi
          Next tidak diinginkan untuk logo pihak ketiga. */}
      <Image
        src={job.companyLogo}
        alt=""
        aria-hidden="true"
        width={48}
        height={48}
        unoptimized
        referrerPolicy="no-referrer"
        className="size-12 object-contain p-1"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

const TYPE_LABEL: Record<JobType, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  contract: 'Contract',
  internship: 'Magang',
};

/**
 * Pengalaman untuk ditampilkan di kartu — HANYA string literal dari teks
 * iklan (judul + deskripsi), bukan hasil perkiraan experienceBand: rentang
 * "X–Y tahun" tampil apa adanya, "X+ tahun" tetap "X+ tahun", "minimal X
 * tahun" jadi "X+ tahun", "senior" jadi "Senior", entry/junior/fresh
 * graduate jadi "Entry level". Null bila iklan tidak menyebutkannya.
 */
export function experienceText(job: HunterJob): string | null {
  const text = `${job.title} ${job.description ?? ''}`;
  const unit = (raw: string) => (/tahun/i.test(raw) ? 'tahun' : 'years');
  const range = text.match(/(\d+)\s*[-–]\s*(\d+)\s*(tahun|years?)\b/i);
  if (range) return `${range[1]}–${range[2]} ${unit(range[3])}`;
  const plus = text.match(/(\d+)\s*\+\s*(tahun|years?)\b/i);
  if (plus) return `${plus[1]}+ ${unit(plus[2])}`;
  const min = text.match(
    /\b(minimal|minimum|at least)\s*(\d+)\s*(tahun|years?)\b/i,
  );
  if (min) return `${min[2]}+ ${unit(min[3])}`;
  if (/\bsenior\b/i.test(text)) return 'Senior';
  if (/\b(entry level|fresh graduate|junior)\b/i.test(text))
    return 'Entry level';
  return null;
}

/**
 * Waktu posting relatif dari ISO date vs sekarang ("X jam lalu" /
 * "X hari lalu" / "X minggu lalu"). Null bila tanggal kosong, tak terurai,
 * atau di masa depan — elemennya lalu disembunyikan, bukan menampilkan
 * tanggal mentah.
 */
export function relativePosted(datePosted: string): string | null {
  const time = Date.parse(datePosted);
  if (Number.isNaN(time)) return null;
  const diffMs = Date.now() - time;
  if (diffMs < 0) return null;
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return 'Baru saja';
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return `${Math.floor(days / 7)} minggu lalu`;
}

// Aksi kartu: Button variant accent / brand-outline, versi ringkas.
const btnCardAccent = cn(
  buttonVariants({ variant: 'accent', size: null }),
  'min-h-11 rounded-xl px-3 py-2.5 text-xs',
);
const btnCardOutline = cn(
  buttonVariants({ variant: 'brand-outline', size: null }),
  'min-h-11 rounded-xl px-3 py-2.5 text-xs',
);

const META = 'inline-flex items-center gap-1.5';
const META_ICON = 'size-[15px] text-primary';
const PILL =
  'whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-black text-primary';

/**
 * Satu kartu lowongan.
 * - `score`: % Job Match dari CV dasar; `null` bila tak ada kata kunci yang
 *   cocok, `undefined` bila belum ada CV dasar.
 * - `saved`: tombol simpan; tidak dirender bila tidak diberikan.
 * - `headingLevel`: h2 di /lowongan, h3 di halaman yang kartunya ada di
 *   bawah judul seksi (career-intelligence).
 */
export function JobCard({
  job,
  score,
  match,
  onCreateCv,
  saved,
  application,
  headingLevel: Heading = 'h2',
}: {
  job: HunterJob;
  score: number | null | undefined;
  /** Rincian keyword di balik skor, supaya angka % bisa dijelaskan. */
  match?: KeywordMatch;
  onCreateCv: (job: HunterJob) => void;
  saved?: { isSaved: boolean; onToggle: () => void };
  application?: {
    status: ApplicationStatus | '';
    onChange: (status: ApplicationStatus | '') => void;
  };
  headingLevel?: 'h2' | 'h3';
}) {
  const type = normalizedType(job);
  const exp = experienceText(job);
  const posted = relativePosted(job.datePosted);
  const checked = formatCheckedDate(job.lastChecked);
  const salary = salaryLabel(job.salary);
  const slug = jobSlug(job);
  const detailHref = slug ? `/lowongan/${slug}` : job.jobUrl;
  const detailExternal = slug ? {} : { target: '_blank', rel: 'noreferrer' };
  const notes = [
    job.flagDemoLike ? 'Perlu dicek — mirip lowongan demo' : null,
    !job.description ? 'Deskripsi belum ada — tempel di editor' : null,
  ].filter(Boolean);

  return (
    <li className="grid grid-cols-[48px_minmax(0,1fr)] gap-[15px] rounded-2xl bg-white p-[15px_17px] text-foreground shadow-[0_3px_0_rgba(0,0,0,0.08)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(0,0,0,0.16)] lg:grid-cols-[48px_minmax(0,1fr)_auto]">
      <CompanyLogo job={job} />
      <div className="min-w-0">
        <Heading className="text-[17px] font-black leading-[1.2] tracking-[-0.025em]">
          <a
            href={detailHref}
            {...detailExternal}
            className="-my-2 inline-flex min-h-11 items-center py-0.5 hover:underline"
          >
            {job.title}
          </a>
        </Heading>
        <p className="mt-1 text-[13px] font-bold text-foreground-soft">
          {job.company}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-[15px] gap-y-1 text-xs font-semibold text-foreground-soft">
          {job.location ? (
            <span className={META}>
              <MapPin className={META_ICON} aria-hidden="true" />
              {job.location}
            </span>
          ) : isRemoteJob(job) ? (
            <span className={META}>
              <MapPin className={META_ICON} aria-hidden="true" />
              Remote
            </span>
          ) : null}
          <span className={META}>{isRemoteJob(job) ? 'Remote' : 'Onsite'}</span>
          {type && (
            <span className={META}>
              <Briefcase className={META_ICON} aria-hidden="true" />
              {TYPE_LABEL[type]}
            </span>
          )}
          {exp && (
            <span className={META}>
              <BarChart3 className={META_ICON} aria-hidden="true" />
              {exp}
            </span>
          )}
        </div>
        {/* Waktu relatif dihitung dari jam server lalu jam browser; boleh beda sedikit. */}
        <p
          className="mt-1.5 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground"
          suppressHydrationWarning
        >
          Sumber:{' '}
          <a
            href={job.jobUrl}
            target="_blank"
            rel="noreferrer"
            className="-my-3 inline-flex min-h-11 items-center px-1 font-bold text-primary underline-offset-2 hover:underline"
          >
            {siteName(job.site)} ↗
          </a>
          {posted ? ` · ${posted}` : ''}
        </p>
        {checked && (
          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-primary">
            <BadgeCheck className="size-3" aria-hidden="true" />
            Dicek masih buka · {checked}
          </p>
        )}
        {salary ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-accent px-3 py-1.5 text-sm font-black text-primary">
            <Wallet className="size-4 shrink-0" aria-hidden="true" />
            Gaji: {salary}
          </p>
        ) : (
          <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
            Gaji tidak dicantumkan perusahaan.
          </p>
        )}
        {notes.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground/80">
            {notes.join(' · ')}
          </p>
        )}
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-3.5 border-t border-border pt-2.5 lg:col-span-1 lg:border-0 lg:pt-0">
        {score === undefined ? (
          <span className={cn(PILL, 'bg-surface')}>
            Lengkapi profil untuk Job Match
          </span>
        ) : score === null ? (
          <span className={cn(PILL, 'bg-surface')}>
            Belum ada kata kunci yang cocok
          </span>
        ) : (
          <span className={cn(PILL, 'bg-brand-accent')}>✦ {score}% cocok</span>
        )}
        {typeof score === 'number' && match && match.keywords.length > 0 && (
          <details className="w-full text-xs text-foreground-soft">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">
              Kenapa {score}%? {match.matched.length} dari{' '}
              {match.keywords.length} keyword ada di CV dasar
            </summary>
            {match.matched.length > 0 && (
              <p className="mt-1.5">
                <span className="font-bold">Sudah ada:</span>{' '}
                {match.matched.join(', ')}
              </p>
            )}
            {match.missing.length > 0 && (
              <p className="mt-1">
                <span className="font-bold">Belum ada:</span>{' '}
                {match.missing.join(', ')}. Tambahkan ke CV hanya jika memang
                kamu kuasai.
              </p>
            )}
          </details>
        )}
        {posted && (
          <span
            className="whitespace-nowrap text-xs font-semibold text-muted-foreground"
            suppressHydrationWarning
          >
            {posted}
          </span>
        )}
        {saved && (
          <button
            type="button"
            onClick={saved.onToggle}
            aria-pressed={saved.isSaved}
            aria-label={
              saved.isSaved ? 'Hapus dari tersimpan' : 'Simpan lowongan'
            }
            title={saved.isSaved ? 'Tersimpan' : 'Simpan'}
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-[9px] text-primary transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              saved.isSaved && 'bg-surface',
            )}
          >
            <Bookmark
              className="size-[21px]"
              fill={saved.isSaved ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        )}
        {application && (
          <label className="flex w-full items-center gap-2 text-xs font-bold text-foreground-soft lg:w-auto">
            Status lamaran
            <select
              value={application.status}
              onChange={(e) =>
                application.onChange(e.target.value as ApplicationStatus | '')
              }
              className="min-h-11 rounded-lg border border-border bg-white px-2 py-1.5 text-xs font-bold text-foreground"
            >
              <option value="">Belum dilacak</option>
              {APPLICATION_STATUSES.map((status) => (
                <option key={status.id} value={status.id}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex w-full flex-wrap gap-2 lg:w-auto">
          <button
            type="button"
            onClick={() => onCreateCv(job)}
            className={cn(
              btnCardAccent,
              'flex-1 lg:min-w-[145px] lg:flex-none',
            )}
          >
            Buat CV &amp; Lamar ↗
          </button>
          <a
            href={detailHref}
            {...detailExternal}
            className={cn(btnCardOutline, 'flex-1 lg:flex-none')}
          >
            Lihat Detail
          </a>
        </div>
      </div>
    </li>
  );
}
