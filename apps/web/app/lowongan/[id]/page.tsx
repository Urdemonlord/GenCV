import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import { jobSlug, salaryLabel, type HunterJob } from '@/lib/cv/hunter';
import { pageMetadata, SITE_URL } from '@/lib/seo';
import { SiteFooter } from '../../components/landing/sections';
import { SiteHeader } from '../../components/landing/site-header';
import { CompanyLogo } from '../job-card';
import { formatCheckedDate, siteName } from '../job-meta';
import { DetailMatch } from './detail-match';

/**
 * Halaman satu lowongan. Bisa dibagikan dan ketemu mesin pencari.
 * Data dari feed yang sama dengan daftar lowongan.
 */
export const dynamic = 'force-dynamic';

async function findJob(
  id: string,
): Promise<{ job: HunterJob | null; feedOk: boolean }> {
  const feed = await fetchHunterFeed();
  if (!feed) return { job: null, feedOk: false };
  return {
    job: feed.jobs.find((job) => jobSlug(job) === id) ?? null,
    feedOk: true,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { job } = await findJob(id);
  if (!job)
    return pageMetadata({
      title: 'Lowongan',
      description: 'Lowongan kerja di Ayo Kerja.',
      path: `/lowongan/${id}`,
    });
  return pageMetadata({
    title: `${job.title} di ${job.company}`,
    description: `Lowongan ${job.title} di ${job.company}${job.location ? `, ${job.location}` : ''}. Cek kecocokan CV kamu, lalu lamar di sumber aslinya.`,
    path: `/lowongan/${id}`,
  });
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { job, feedOk } = await findJob(id);
  // Feed mati bukan berarti lowongan hilang: jangan 404, biar dicoba lagi.
  if (!feedOk) throw new Error('Feed lowongan tidak terjangkau');
  if (!job) notFound();
  const salary = salaryLabel(job.salary);
  const checked = formatCheckedDate(job.lastChecked);
  const shareUrl = `${SITE_URL}/lowongan/${id}`;
  const waShare = `https://wa.me/?text=${encodeURIComponent(`${job.title} di ${job.company}: ${shareUrl}`)}`;
  const paragraphs = job.description
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  return (
    <>
      <SiteHeader />
      <main className="bg-primary py-8 text-white lg:py-12">
        <div className="mx-auto max-w-[900px] px-4">
          <Link
            href="/lowongan"
            className="text-sm font-extrabold text-brand-accent underline"
          >
            Kembali ke daftar lowongan
          </Link>
          <article className="mt-5 rounded-2xl bg-white p-6 text-foreground lg:p-8">
            <div className="flex items-start gap-4">
              <CompanyLogo job={job} />
              <div className="min-w-0">
                <h1 className="text-2xl font-black leading-tight">
                  {job.title}
                </h1>
                <p className="mt-1 font-bold text-foreground-soft">
                  {job.company}
                </p>
                <p className="mt-2 text-sm font-semibold text-foreground-soft">
                  {[
                    job.location,
                    job.jobType,
                    job.isRemote ? 'Remote' : 'Onsite',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {salary ? (
                  <p className="mt-3 inline-flex rounded-full bg-brand-accent px-3 py-1.5 text-base font-black text-primary">
                    Gaji: {salary}
                  </p>
                ) : (
                  <p className="mt-2 text-sm font-semibold text-muted-foreground">
                    Gaji tidak dicantumkan perusahaan.
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  Sumber: {siteName(job.site)}
                  {checked ? ` · Dicek masih buka ${checked}` : ''}
                </p>
              </div>
            </div>
            <div className="mt-5">
              <DetailMatch description={job.description || job.title} />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={job.jobUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-[13px] bg-brand-accent px-5 py-3 text-sm font-extrabold text-primary"
              >
                Lamar di sumber asli
              </a>
              <a
                href={waShare}
                target="_blank"
                rel="noreferrer"
                className="rounded-[13px] border-2 border-primary px-5 py-3 text-sm font-extrabold text-primary"
              >
                Bagikan ke WhatsApp
              </a>
            </div>
            {paragraphs.length > 0 ? (
              <div className="mt-8 space-y-4 text-[15px] leading-relaxed text-foreground-soft">
                {paragraphs.map((part, index) => (
                  <p key={index} className="whitespace-pre-line">
                    {part}
                  </p>
                ))}
              </div>
            ) : (
              <p className="mt-8 text-sm text-muted-foreground">
                Deskripsi lengkap ada di sumber aslinya.
              </p>
            )}
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
