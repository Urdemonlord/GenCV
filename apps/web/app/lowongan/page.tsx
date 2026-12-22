import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { SiteFooter } from '../components/landing/sections';
import { SiteHeader } from '../components/landing/site-header';
import { isSyncConfigured } from '@/lib/sync/config';
import { JobList } from './job-list';
import { SubscribeForm } from './subscribe-form';
import { fetchInitialFeed } from './initial-feed';

export const metadata: Metadata = pageMetadata({
  title: 'Lowongan Kerja Terbaru',
  description:
    'Lowongan kerja terbaru dari LinkedIn, Indeed, dan Glassdoor, diperbarui tiap hari. Cek kecocokan dengan CV-mu dan buat CV khusus untuk tiap lowongan.',
  path: '/lowongan',
});

// Per request, seperti /masuk: apakah login tersedia adalah properti deployment,
// dan JobList membutuhkannya untuk memutuskan apakah pembuatan CV harus login.
export const dynamic = 'force-dynamic';

// Tema mockup sekarang global (globals.css), jadi pembungkus lokal di sini
// tidak diperlukan lagi.
export default async function LowonganPage({
  searchParams,
}: {
  searchParams: Promise<{ subscribed?: string }>;
}) {
  const { subscribed } = await searchParams;
  // 24 lowongan pertama dirender di server supaya ada di HTML (terindeks,
  // tampil tanpa menunggu JS) tanpa membawa seluruh feed. Browser mengambil
  // sisanya di latar; lihat fetchInitialFeed dan useJobFeed.
  const initialFeed = await fetchInitialFeed('all');
  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh]">
        {subscribed === '1' && (
          <p
            role="status"
            className="bg-primary px-4 py-3 text-center text-sm font-extrabold text-white"
          >
            Berhasil berlangganan. Kabar lowongan baru akan masuk ke email kamu
            sesuai pilihan frekuensimu.
          </p>
        )}
        <JobList
          syncConfigured={isSyncConfigured()}
          initialFeed={initialFeed}
        />
        <SubscribeForm />
      </main>
      <SiteFooter />
    </>
  );
}
