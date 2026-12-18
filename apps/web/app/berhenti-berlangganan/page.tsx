'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

/**
 * Landing page for the digest email link. IRIS templates carry one action URL,
 * so this page offers both destinations. Unsubscribe only happens on the button
 * POST, never on page load, because mail scanners prefetch links.
 */
function BerhentiContent() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>(
    'idle',
  );

  async function berhenti() {
    if (state === 'busy') return;
    setState('busy');
    try {
      const response = await fetch('/api/subscribe/unsubscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json()) as { ok?: boolean };
      setState(data.ok ? 'done' : 'failed');
    } catch {
      setState('failed');
    }
  }

  return (
    <main className="mx-auto max-w-[640px] px-4 py-12 text-foreground">
      <h1 className="text-2xl font-black tracking-[-0.01em] sm:text-3xl">
        Kabar lowongan Ayo Kerja
      </h1>
      {state === 'done' ? (
        <p role="status" className="mt-4 font-medium leading-[1.55]">
          Kamu sudah berhenti berlangganan. Email kabar lowongan tidak akan
          dikirim lagi ke alamatmu.
        </p>
      ) : (
        <>
          <p className="mt-4 font-medium leading-[1.55] text-foreground-soft">
            Lowongan baru minggu ini sudah masuk. Lihat daftarnya, atau berhenti
            menerima email ini.
          </p>
          {state === 'failed' && (
            <p role="alert" className="mt-4 font-bold text-primary">
              Tautan ini tidak bisa dipakai. Mungkin sudah diganti email yang
              lebih baru. Pakai tautan dari email terakhir, ya.
            </p>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/lowongan"
              className="inline-flex min-h-11 items-center justify-center rounded-[14px] bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong"
            >
              Lihat lowongan baru
            </Link>
            <button
              type="button"
              onClick={berhenti}
              disabled={state === 'busy' || !token}
              className="inline-flex min-h-11 items-center justify-center rounded-[14px] border-[1.5px] border-primary px-6 text-sm font-extrabold text-primary transition hover:bg-brand-accent disabled:opacity-60"
            >
              {state === 'busy' ? 'Memproses...' : 'Berhenti berlangganan'}
            </button>
          </div>
        </>
      )}
    </main>
  );
}

export default function BerhentiBerlanggananPage() {
  return (
    <Suspense>
      <BerhentiContent />
    </Suspense>
  );
}
