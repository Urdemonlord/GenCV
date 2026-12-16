import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { SiteFooter } from '../components/landing/sections';
import { SiteHeader } from '../components/landing/site-header';
import { isSyncConfigured } from '@/lib/sync/config';
import { isEmailConfigured } from '@/lib/sync/email';
import { LupaPasswordForm } from './lupa-password-form';

export const metadata: Metadata = pageMetadata({
  title: 'Lupa password',
  description: 'Minta tautan untuk membuat password baru akun Ayo Kerja.',
  path: '/lupa-password',
  index: false,
});

export const dynamic = 'force-dynamic';

export default function LupaPasswordPage() {
  // Both must hold: without IRIS email the form would promise a link that never arrives.
  const configured = isSyncConfigured() && isEmailConfigured();

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-brand-accent">
        {configured ? (
          <LupaPasswordForm />
        ) : (
          <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
            <div className="card-sticker p-6 sm:p-8">
              <h1 className="font-display text-3xl font-black tracking-[-0.02em]">
                Belum tersedia
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Sinkronisasi cloud belum diaktifkan di server ini, jadi belum
                ada akun yang bisa diatur ulang.
              </p>
            </div>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
