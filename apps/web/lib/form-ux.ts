/**
 * Pure form UX rules shared by the sign-in and subscribe forms.
 * Kept free of JSX so the behaviour is unit-tested without a browser.
 */

export function validateEmail(value: string): string | undefined {
  if (!value.trim()) return 'Email wajib diisi.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
    return 'Format email belum benar, contoh nama@contoh.com.';
  return undefined;
}

export function validatePassword(
  value: string,
  mode: 'masuk' | 'daftar',
): string | undefined {
  if (!value) return 'Password wajib diisi.';
  if (mode === 'daftar' && value.length < 8)
    return 'Password minimal 8 karakter.';
  return undefined;
}

/**
 * Which field a server auth error sticks to. Only errors that name one
 * field are attached to it. An ambiguous error such as wrong email or
 * password stays a form error, because sticking it to the password would
 * imply the email is correct.
 */
export function authErrorField(message: string): 'email' | 'password' | null {
  if (message.includes('sudah terdaftar') || message.includes('Format email')) {
    return 'email';
  }
  if (message.includes('Password minimal')) return 'password';
  return null;
}

export function passwordToggleLabel(showPassword: boolean): string {
  return showPassword ? 'Sembunyikan password' : 'Lihat password';
}

/**
 * Subscribe failure wording. Neutral on purpose: the failure can be the
 * network, the captcha, or the server, and none of them may reveal
 * whether the address is already subscribed.
 */
export const SUBSCRIBE_FAILURE_MESSAGE =
  'Belum terkirim. Periksa koneksi lalu tekan Coba lagi.';
