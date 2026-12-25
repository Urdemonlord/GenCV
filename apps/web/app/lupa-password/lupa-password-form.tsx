'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Button, Field, Input } from '@/components/ds';
import { authClient } from '@/lib/sync/auth-client';
import { RESET_REQUEST_SENT_MESSAGE } from '@/lib/sync/messages';
import { getTurnstileToken } from '@/lib/turnstile-client';

/**
 * Minta tautan atur ulang password.
 *
 * Jawabannya selalu sama, email terdaftar atau tidak. Menyebut mana yang terdaftar akan
 * membocorkan daftar akun ke siapa pun yang mencoba.
 */
export function LupaPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(
      new FormData(event.currentTarget).get('email') ?? '',
    ).trim();

    setBusy(true);
    setError(null);
    try {
      const turnstileToken = await getTurnstileToken();
      const result = await authClient.requestPasswordReset(
        {
          email,
          redirectTo: '/atur-ulang-password',
        },
        turnstileToken
          ? { headers: { 'x-turnstile-token': turnstileToken } }
          : undefined,
      );
      if (result.error) {
        // 429 dan 503 boleh disebut apa adanya: keduanya tidak membocorkan status email.
        setError(
          result.error.status === 429
            ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
            : result.error.status === 503
              ? 'Sinkronisasi cloud belum diaktifkan di server ini.'
              : 'Terjadi kesalahan. Coba lagi.',
        );
        return;
      }
      setSent(true);
    } catch {
      setError(
        'Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <div className="card-sticker p-6 sm:p-8">
        <p className="flex items-center gap-2.5 text-[13px] font-black uppercase tracking-[0.045em] text-primary">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 rounded-[3px] bg-primary"
          />
          Akun
        </p>
        <h1 className="mt-4 font-display text-3xl font-black tracking-[-0.02em]">
          Lupa password
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Masukkan email akunmu. Kami kirim tautan untuk membuat password baru.
        </p>

        {sent ? (
          <p
            role="status"
            className="mt-8 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm"
          >
            {RESET_REQUEST_SENT_MESSAGE}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <Field label="Email">
              {(control) => (
                <Input
                  {...control}
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@contoh.com"
                  disabled={busy}
                />
              )}
            </Field>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={busy}
            >
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              {busy ? 'Mengirim…' : 'Kirim tautan'}
            </Button>
          </form>
        )}

        <p className="mt-6 text-sm">
          <Link href="/masuk" className="text-primary hover:underline">
            Kembali masuk
          </Link>
        </p>
      </div>
    </div>
  );
}
