import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { SiteFooter } from '../components/landing/sections';
import { SiteHeader } from '../components/landing/site-header';
import { AturUlangPasswordForm } from './atur-ulang-password-form';

export const metadata: Metadata = pageMetadata({
  title: 'Password baru',
  description: 'Buat password baru untuk akun Ayo Kerja.',
  path: '/atur-ulang-password',
  index: false,
});

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default async function AturUlangPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  // Better Auth mengarahkan ke sini dengan ?token= kalau sah, ?error=INVALID_TOKEN kalau tidak.
  const token = first(params.error) ? null : (first(params.token) ?? null);

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-brand-accent">
        <AturUlangPasswordForm token={token} />
      </main>
      <SiteFooter />
    </>
  );
}
