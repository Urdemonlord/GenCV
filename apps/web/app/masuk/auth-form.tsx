'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Button, Field, Input } from '@/components/ds';
import { authClient } from '@/lib/sync/auth-client';
import { runSyncRound } from '@/lib/sync/client';
import { authErrorMessage, type AuthMode } from '@/lib/sync/messages';
import { getTurnstileToken } from '@/lib/turnstile-client';

/** Hanya path lokal yang boleh jadi tujuan kembali — bukan URL luar (open redirect). */
function safeCallbackURL(value: string | undefined): string {
  return value && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/dashboard';
}

/**
 * Sign-in / sign-up form.
 *
 * One form for both actions: the fields are identical and only the wording and the call differ,
 * so a second page would be a copy with two strings changed. The mode lives in state rather
 * than the URL because it is not worth a navigation, and losing form contents to a route change
 * would be worse than losing the mode.
 *
 * Setelah berhasil masuk, satu ronde sinkronisasi jalan dulu: CV lokal yang dibuat sebelum
 * punya akun ikut ter-upload ke akun, dan CV dari perangkat lain ikut ter-download — jadi
 * akun benar-benar jadi profilnya, bukan sekadar pintu masuk.
 */
export function AuthForm({
  initialMode = 'masuk',
  callbackURL,
}: {
  initialMode?: AuthMode;
  callbackURL?: string;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const name = String(data.get('name') ?? '').trim();

    setBusy(true);
    setError(null);
    try {
      // `name` is only sent when creating an account: Better Auth rejects it on sign-in, and
      // requiring it there would block every existing user.
      // Captcha only on sign-up. Sign-in stays captcha-free so existing users are
      // never locked out when Turnstile has a bad day.
      const turnstileToken =
        mode === 'daftar' ? await getTurnstileToken() : null;
      const result =
        mode === 'daftar'
          ? await authClient.signUp.email(
              {
                email,
                password,
                name: name || email,
              },
              turnstileToken
                ? { headers: { 'x-turnstile-token': turnstileToken } }
                : undefined,
            )
          : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(authErrorMessage(result.error, mode));
        return;
      }
      // Sinkronisasi best-effort sebelum pindah halaman: gagal sinkron tidak
      // membatalkan login — panel dashboard bisa mencoba lagi, dan CV lokal
      // tetap aman di perangkat ini.
      try {
        await runSyncRound(fetch, result.data?.user?.id);
      } catch {
        // Diabaikan dengan sengaja; lihat komentar di atas.
      }
      // A full navigation, not `router.push`: the session arrives in a Set-Cookie header, and
      // the server components on the dashboard render from that cookie.
      window.location.assign(safeCallbackURL(callbackURL));
    } catch {
      setError(
        'Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.',
      );
    } finally {
      setBusy(false);
    }
  };

  const isSignUp = mode === 'daftar';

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
          {isSignUp ? 'Buat akun' : 'Masuk'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isSignUp
            ? 'Akun diperlukan untuk membuat CV baru. CV tersimpan di akunmu dan bisa dibuka dari perangkat lain.'
            : 'Masuk supaya CV di perangkat ini ikut tersimpan di akunmu dan bisa dibuka dari perangkat lain.'}
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          {isSignUp && (
            <Field
              label="Nama"
              hint="Dipakai untuk menyapa kamu. Boleh dikosongkan."
            >
              {(control) => (
                <Input
                  {...control}
                  name="name"
                  autoComplete="name"
                  placeholder="Nama kamu"
                  disabled={busy}
                />
              )}
            </Field>
          )}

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

          <Field
            label="Password"
            hint={isSignUp ? 'Minimal 8 karakter.' : undefined}
          >
            {(control) => (
              <Input
                {...control}
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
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
            {busy ? 'Memproses…' : isSignUp ? 'Buat akun' : 'Masuk'}
          </Button>
        </form>

        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <button
            type="button"
            className="text-primary hover:underline"
            disabled={busy}
            onClick={() => {
              setMode(isSignUp ? 'masuk' : 'daftar');
              setError(null);
            }}
          >
            {isSignUp
              ? 'Sudah punya akun? Masuk'
              : 'Belum punya akun? Buat akun'}
          </button>
          {!isSignUp && (
            <Link
              href="/lupa-password"
              className="text-primary hover:underline"
            >
              Lupa password?
            </Link>
          )}
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          <Link href="/dashboard" className="hover:underline">
            Lanjut tanpa akun
          </Link>{' '}
          — CV kamu tetap tersimpan di perangkat ini.
        </p>
      </div>
    </div>
  );
}
