'use client';

import { useState, type FormEvent } from 'react';
import { Mail } from 'lucide-react';

/**
 * Weekly new-jobs digest signup. The answer is always the same generic message,
 * matching the API, so the form never reveals whether an address is subscribed.
 */
export function SubscribeForm() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const keywords = String(form.get('keywords') ?? '').trim();
    if (!email || busy) return;
    setBusy(true);
    try {
      await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, keywords }),
      });
    } catch {
      // Same generic message either way; a network error must not look different.
    }
    setBusy(false);
    setDone(true);
  }

  return (
    <section
      id="berlangganan"
      aria-labelledby="berlangganan-judul"
      className="bg-brand-accent text-foreground"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-8 lg:py-10">
        <h2
          id="berlangganan-judul"
          className="flex items-center gap-2.5 text-xl font-black tracking-[-0.01em] sm:text-2xl"
        >
          <Mail className="size-6 shrink-0 text-primary" aria-hidden="true" />
          Kabar lowongan baru, seminggu sekali
        </h2>
        <p className="mt-2 max-w-[620px] text-sm font-medium leading-[1.55] text-foreground-soft sm:text-base">
          Lowongan baru masuk tiap hari. Berlangganan biar tidak ketinggalan,
          kami kirim ringkasannya ke email kamu. Isi kata kunci bila hanya mau
          lowongan tertentu, contoh golang, data, marketing.
        </p>
        {done ? (
          <p
            role="status"
            className="mt-4 max-w-[620px] font-bold text-primary"
          >
            Kalau email itu valid, tautan konfirmasi sudah dikirim. Cek inbox
            kamu, lalu klik tautannya untuk mulai menerima kabar.
          </p>
        ) : (
          <form
            onSubmit={submit}
            className="mt-4 flex max-w-[620px] flex-col gap-2 sm:flex-row"
          >
            <label className="flex min-h-11 flex-1 items-center rounded-[14px] border-[1.5px] border-primary bg-white px-4">
              <span className="sr-only">Alamat email</span>
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="email@kamu.com"
                className="w-full min-w-0 bg-transparent py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </label>
            <label className="flex min-h-11 flex-1 items-center rounded-[14px] border-[1.5px] border-primary bg-white px-4">
              <span className="sr-only">Kata kunci, boleh kosong</span>
              <input
                type="text"
                name="keywords"
                placeholder="Kata kunci, boleh kosong"
                className="w-full min-w-0 bg-transparent py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 shrink-0 rounded-[14px] bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong disabled:opacity-60"
            >
              {busy ? 'Mengirim...' : 'Berlangganan'}
            </button>
          </form>
        )}
        <p className="mt-3 text-xs font-medium text-foreground-soft">
          Email hanya untuk kabar lowongan baru. Berhenti kapan saja dari tautan
          di setiap email.
        </p>
      </div>
    </section>
  );
}
