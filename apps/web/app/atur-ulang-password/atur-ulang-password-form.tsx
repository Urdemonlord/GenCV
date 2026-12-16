'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Button, Field, Input } from '@/components/ds';
import { authClient } from '@/lib/sync/auth-client';
import { resetPasswordErrorMessage } from '@/lib/sync/messages';

/**
 * Buat password baru dari tautan email.
 *
 * Tautan email mampir dulu ke endpoint Better Auth yang memeriksa token, lalu diarahkan ke
 * sini dengan `?token=` kalau sah atau `?error=INVALID_TOKEN` kalau kedaluwarsa/sudah dipakai.
 * Token sekali pakai dan semua sesi lama dicabut setelah password diganti.
 */
export function AturUlangPasswordForm({ token }: { token: string | null }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    const confirm = String(data.get('confirm') ?? '');

    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirm) {
      setError('Password baru dan ulangannya tidak sama.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (result.error) {
        setError(resetPasswordErrorMessage(result.error));
        return;
      }
      setDone(true);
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
          Password baru
        </h1>

        {!token ? (
          <>
            <p
              role="alert"
              className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.
            </p>
            <p className="mt-6 text-sm">
              <Link
                href="/lupa-password"
                className="text-primary hover:underline"
              >
                Minta tautan baru
              </Link>
            </p>
          </>
        ) : done ? (
          <>
            <p
              role="status"
              className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm"
            >
              Password sudah diganti. Semua sesi lama dikeluarkan. Masuk lagi
              dengan password baru.
            </p>
            <p className="mt-6 text-sm">
              <Link href="/masuk" className="text-primary hover:underline">
                Masuk sekarang
              </Link>
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Buat password baru untuk akunmu. Setelah diganti, semua perangkat
              harus masuk lagi.
            </p>
            <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
              <Field label="Password baru" hint="Minimal 8 karakter.">
                {(control) => (
                  <Input
                    {...control}
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    disabled={busy}
                  />
                )}
              </Field>
              <Field label="Ulangi password baru">
                {(control) => (
                  <Input
                    {...control}
                    name="confirm"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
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
                {busy && (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                )}
                {busy ? 'Menyimpan…' : 'Simpan password baru'}
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
