'use client';

import { useState, type FormEvent } from 'react';
import { Mail } from 'lucide-react';
import { getTurnstileToken } from '@/lib/turnstile-client';
import { SUBSCRIBE_FAILURE_MESSAGE } from '@/lib/form-ux';

/**
 * New-jobs digest signup, weekly or daily, with optional keywords and city.
 * The success answer is always the same generic message, matching the API,
 * so the form never reveals whether an address is subscribed. A network
 * failure is shown honestly with a retry, because it reveals nothing about
 * the address. A confirmed address changing preferences gets a confirm
 * email first.
 */
export function SubscribeForm() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const keywords = String(form.get('keywords') ?? '').trim();
    const frequency = String(form.get('frequency') ?? 'weekly');
    const city = String(form.get('city') ?? '').trim();
    if (!email || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const turnstileToken = await getTurnstileToken();
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(turnstileToken ? { 'x-turnstile-token': turnstileToken } : {}),
        },
        body: JSON.stringify({ email, keywords, frequency, city }),
      });
      if (!response.ok) throw new Error('subscribe failed');
      setDone(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  const fieldClass =
    'flex min-h-11 items-center rounded-[14px] border-[1.5px] bg-white px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary';
  const inputClass =
    'w-full min-w-0 bg-transparent py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground';
  const labelClass = 'mb-1.5 block text-sm font-extrabold text-primary';
  const optionalClass = 'font-medium text-foreground-soft';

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
          Kabar lowongan baru ke email kamu
        </h2>
        <p className="mt-2 max-w-[620px] text-sm font-medium leading-[1.55] text-foreground-soft sm:text-base">
          Lowongan baru masuk tiap hari. Pilih kabar mingguan atau harian, kami
          kirim ringkasannya ke email kamu. Isi kata kunci dan kota bila hanya
          mau lowongan tertentu.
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
          <form onSubmit={submit} className="mt-5 max-w-[980px]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
              <div className="lg:flex-[2]">
                <label htmlFor="berlangganan-email" className={labelClass}>
                  Alamat email
                </label>
                <div className={`${fieldClass} border-primary`}>
                  <input
                    id="berlangganan-email"
                    type="email"
                    name="email"
                    required
                    autoComplete="email"
                    placeholder="email@kamu.com"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="lg:flex-1">
                <label htmlFor="berlangganan-kata-kunci" className={labelClass}>
                  Kata kunci <span className={optionalClass}>(opsional)</span>
                </label>
                <div className={`${fieldClass} border-primary/40`}>
                  <input
                    id="berlangganan-kata-kunci"
                    type="text"
                    name="keywords"
                    placeholder="Contoh: golang, data"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="lg:flex-1">
                <label htmlFor="berlangganan-kota" className={labelClass}>
                  Kota <span className={optionalClass}>(opsional)</span>
                </label>
                <div className={`${fieldClass} border-primary/40`}>
                  <input
                    id="berlangganan-kota"
                    type="text"
                    name="city"
                    placeholder="Contoh: Jakarta"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <fieldset>
                <legend className="sr-only">Frekuensi kabar</legend>
                <div className="flex min-h-11 items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="text-sm font-medium text-foreground-soft"
                  >
                    Frekuensi
                  </span>
                  <label className="relative flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 text-sm font-medium text-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
                    <input
                      type="radio"
                      name="frequency"
                      value="weekly"
                      defaultChecked
                      className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                    <span
                      aria-hidden="true"
                      className="size-4 shrink-0 rounded-full border-2 border-primary peer-checked:bg-primary peer-checked:shadow-[inset_0_0_0_3px_white] [forced-color-adjust:none]"
                    />
                    Mingguan
                  </label>
                  <label className="relative flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 text-sm font-medium text-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
                    <input
                      type="radio"
                      name="frequency"
                      value="daily"
                      className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                    <span
                      aria-hidden="true"
                      className="size-4 shrink-0 rounded-full border-2 border-primary peer-checked:bg-primary peer-checked:shadow-[inset_0_0_0_3px_white] [forced-color-adjust:none]"
                    />
                    Harian
                  </label>
                </div>
              </fieldset>
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 shrink-0 rounded-[14px] bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {busy ? 'Mengirim...' : failed ? 'Coba lagi' : 'Berlangganan'}
              </button>
            </div>
            {failed ? (
              <p
                role="alert"
                className="mt-3 max-w-[620px] font-bold text-red-700"
              >
                {SUBSCRIBE_FAILURE_MESSAGE} Isianmu tetap ada.
              </p>
            ) : null}
          </form>
        )}
        <p className="mt-3 text-xs font-medium text-foreground-soft">
          Konfirmasi lewat email dulu sebelum kabar pertama dikirim. Email hanya
          untuk kabar lowongan baru. Berhenti kapan saja dari tautan di setiap
          email.
        </p>
      </div>
    </section>
  );
}
