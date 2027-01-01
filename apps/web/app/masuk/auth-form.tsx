'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button, Field, Input } from '@/components/ds';
import { authClient } from '@/lib/sync/auth-client';
import { runSyncRound } from '@/lib/sync/client';
import {
  authErrorMessage,
  submitFailureMessage,
  type AuthMode,
} from '@/lib/sync/messages';
import { getTurnstileToken } from '@/lib/turnstile-client';
import {
  authErrorField,
  passwordToggleLabel,
  validateEmail,
  cekKataSandi,
} from '@/lib/form-ux';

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
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showName, setShowName] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const name = String(data.get('name') ?? '').trim();

    const emailError = validateEmail(email);
    const passwordError = cekKataSandi(password, mode);
    setFieldErrors({ email: emailError, password: passwordError });
    if (emailError || passwordError) {
      (emailError ? emailRef : passwordRef).current?.focus();
      return;
    }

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
        const message = authErrorMessage(result.error, mode);
        const field = authErrorField(message);
        if (field === 'email') {
          setFieldErrors({ email: message });
          emailRef.current?.focus();
        } else if (field === 'password') {
          setFieldErrors({ password: message });
          passwordRef.current?.focus();
        } else {
          setError(message);
        }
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
    } catch (error) {
      // Turnstile yang gagal dimuat bukan kegagalan jaringan: pesannya
      // dibedakan supaya user tahu harus muat ulang, bukan cek koneksi.
      setError(submitFailureMessage(error));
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
          {isSignUp && !showName && (
            <button
              type="button"
              className="min-h-11 rounded-lg px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              disabled={busy}
              onClick={() => setShowName(true)}
            >
              Tambah nama (opsional)
            </button>
          )}
          {isSignUp && showName && (
            <Field
              label={
                <>
                  Nama{' '}
                  <span className="font-normal text-muted-foreground">
                    (opsional)
                  </span>
                </>
              }
              hint="Dipakai untuk menyapa kamu. Boleh dikosongkan."
            >
              {(control) => (
                <Input
                  {...control}
                  name="name"
                  autoComplete="name"
                  placeholder="Nama kamu"
                  disabled={busy}
                  autoFocus
                />
              )}
            </Field>
          )}

          <Field label="Email" error={fieldErrors.email}>
            {(control) => (
              <Input
                {...control}
                ref={emailRef}
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@contoh.com"
                disabled={busy}
                onBlur={(event) => {
                  // Tangkap nilai sinkron: React men-null-kan
                  // event.currentTarget sesudah handler selesai, sedangkan
                  // updater setState jalan belakangan. Membaca event di
                  // dalam updater melempar TypeError dan form crash.
                  const value = event.currentTarget.value;
                  setFieldErrors((prev) => ({
                    ...prev,
                    email: validateEmail(value),
                  }));
                }}
                onChange={() =>
                  setFieldErrors((prev) => ({ ...prev, email: undefined }))
                }
              />
            )}
          </Field>

          <Field
            label="Password"
            hint={isSignUp ? 'Minimal 8 karakter.' : undefined}
            error={fieldErrors.password}
          >
            {(control) => (
              <div className="relative">
                <Input
                  {...control}
                  ref={passwordRef}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  disabled={busy}
                  className="pr-12"
                  onBlur={(event) => {
                    // Sama seperti email: nilai ditangkap sinkron sebelum
                    // setState, event tidak dibaca di dalam updater.
                    const value = event.currentTarget.value;
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: cekKataSandi(value, mode),
                    }));
                  }}
                  onChange={() =>
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }))
                  }
                />
                <button
                  type="button"
                  aria-label={passwordToggleLabel(showPassword)}
                  aria-pressed={showPassword}
                  disabled={busy}
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-5" aria-hidden="true" />
                  )}
                </button>
              </div>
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
            className="inline-flex min-h-11 items-center text-primary hover:underline"
            disabled={busy}
            onClick={() => {
              setMode(isSignUp ? 'masuk' : 'daftar');
              setError(null);
              setFieldErrors({});
            }}
          >
            {isSignUp
              ? 'Sudah punya akun? Masuk'
              : 'Belum punya akun? Buat akun'}
          </button>
          {!isSignUp && (
            <Link
              href="/lupa-password"
              className="inline-flex min-h-11 items-center text-primary hover:underline"
            >
              Lupa password?
            </Link>
          )}
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center hover:underline"
          >
            Lanjut tanpa akun
          </Link>{' '}
          — CV kamu tetap tersimpan di perangkat ini.
        </p>
      </div>
    </div>
  );
}
