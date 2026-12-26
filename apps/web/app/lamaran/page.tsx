import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { PageHero } from '../components/landing/page-hero';
import { SiteFooter } from '../components/landing/sections';
import { SiteHeader } from '../components/landing/site-header';
import { LamaranClient } from './lamaran-client';

export const metadata: Metadata = pageMetadata({
  title: 'Lamaran saya',
  description: 'Antrean lamaran dan tracking status khusus akun pemilik.',
  path: '/lamaran',
  index: false,
});

export const dynamic = 'force-dynamic';

export default function LamaranPage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh]">
        <PageHero
          eyebrow="Lamaran saya"
          title="Antrean dan tracking lamaran"
          lead="Kandidat hasil scan harian menunggu persetujuan di sini. Lamaran terkirim dipantau statusnya di bagian tracking."
        />
        <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:py-14">
          <LamaranClient />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
