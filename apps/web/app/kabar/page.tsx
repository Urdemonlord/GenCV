import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import { jobSlug, salaryLabel } from '@/lib/cv/hunter';
import { pageMetadata } from '@/lib/seo';
import { SiteFooter } from '../components/landing/sections';
import { SiteHeader } from '../components/landing/site-header';
import { CompanyLogo } from '../lowongan/job-card';
import { postedTime } from '../lowongan/job-filters';
import {
  jobMatchesCity,
  jobMatchesKeywords,
  normalizeCity,
  normalizeKeywords,
} from '@/lib/subscribe';
import { formatCheckedDate, siteName } from '../lowongan/job-meta';

/**
 * Kabar lowongan terbaru: 10 lowongan terbaru dari feed.
 * Tautan email mingguan dan harian membuka halaman ini, dengan saringan
 * kata kunci (?kata=) dan kota (?kota=) milik pelanggan.
 */
export const metadata: Metadata = pageMetadata({
  title: 'Kabar Lowongan Terbaru',
  description:
    'Sepuluh lowongan terbaru dari LinkedIn, JobStreet, dan Glints. Cek kecocokan CV kamu untuk tiap lowongan.',
  path: '/kabar',
});

export const dynamic = 'force-dynamic';

export default async function KabarPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; kata?: string; kota?: string }>;
}) {
  const { token, kata, kota } = await searchParams;
  const keywords = normalizeKeywords(kata ?? '');
  const city = normalizeCity(kota ?? '');
  const feed = await fetchHunterFeed();
  const jobs = [...(feed?.jobs ?? [])]
    .filter((job) => jobMatchesKeywords(job, keywords))
    .filter((job) => jobMatchesCity(job.location, city))
    .sort((a, b) => postedTime(b) - postedTime(a))
    .slice(0, 10);

  return (
    <>
      <SiteHeader />
      <main className="bg-primary py-8 text-white lg:py-12">
        <div className="mx-auto max-w-[900px] px-4">
          <h1 className="text-3xl font-black">Kabar lowongan terbaru</h1>
          <p className="mt-2 max-w-[640px] text-white/85">
            {keywords || city
              ? `${jobs.length} lowongan terbaru yang cocok${keywords ? ` dengan kata kunci ${keywords}` : ''}${city ? ` di kota ${city}` : ''}.`
              : 'Sepuluh lowongan terbaru.'}{' '}
            Buka satu lowongan untuk melihat isi lengkapnya dan kecocokan CV
            kamu.
          </p>
          {jobs.length === 0 ? (
            <p className="mt-8 rounded-2xl bg-white p-6 font-semibold text-foreground">
              Lowongan belum bisa dimuat. Coba lagi nanti, atau buka{' '}
              <Link
                href="/lowongan"
                className="font-black text-primary underline"
              >
                daftar lowongan
              </Link>
              .
            </p>
          ) : (
            <ul className="mt-8 grid gap-[11px]">
              {jobs.map((job) => {
                const slug = jobSlug(job);
                const salary = salaryLabel(job.salary);
                const checked = formatCheckedDate(job.lastChecked);
                return (
                  <li
                    key={job.jobUrl}
                    className="grid grid-cols-[48px_minmax(0,1fr)] gap-[15px] rounded-2xl bg-white p-[15px_17px] text-foreground"
                  >
                    <CompanyLogo job={job} />
                    <div className="min-w-0">
                      <h2 className="text-[17px] font-black leading-[1.2]">
                        {slug ? (
                          <Link
                            href={`/lowongan/${slug}`}
                            className="-my-2 inline-flex min-h-11 items-center py-0.5 hover:underline"
                          >
                            {job.title}
                          </Link>
                        ) : (
                          <a
                            href={job.jobUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="-my-2 inline-flex min-h-11 items-center py-0.5 hover:underline"
                          >
                            {job.title}
                          </a>
                        )}
                      </h2>
                      <p className="mt-1 text-[13px] font-bold text-foreground-soft">
                        {job.company}
                        {job.location ? ` · ${job.location}` : ''}
                      </p>
                      {salary ? (
                        <p className="mt-2 inline-flex rounded-full bg-brand-accent px-3 py-1.5 text-sm font-black text-primary">
                          Gaji: {salary}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs font-semibold text-muted-foreground">
                          Gaji tidak dicantumkan perusahaan.
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Sumber: {siteName(job.site)}
                        {checked ? ` · Dicek masih buka ${checked}` : ''}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/lowongan"
              className="rounded-[13px] bg-brand-accent px-5 py-3 text-sm font-extrabold text-primary"
            >
              Lihat semua lowongan
            </Link>
            {token && (
              <a
                href={`/berhenti-berlangganan?token=${encodeURIComponent(token)}`}
                className="rounded-[13px] border-2 border-white px-5 py-3 text-sm font-extrabold text-white"
              >
                Berhenti berlangganan
              </a>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
