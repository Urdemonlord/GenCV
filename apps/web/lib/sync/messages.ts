/**
 * Indonesian labels for what the auth and sync endpoints report.
 *
 * Kept as pure functions in a module with no JSX and no imports so they can be unit-tested
 * without a browser, a server, or a database. The UI components stay thin: they call these and
 * render the result, instead of growing their own copy of the wording.
 */

/** What a Better Fetch error carries, without importing its types into the UI layer. */
export interface AuthErrorLike {
  message?: string;
  status?: number;
}

/** The two things the sign-in form can be doing. */
export type AuthMode = 'masuk' | 'daftar';

/** Verifikasi keamanan gagal: sebabnya di klien, obatnya muat ulang. */
export const TURNSTILE_FAILURE_MESSAGE =
  'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.';

/** Server tidak terjangkau: sebabnya jaringan, obatnya periksa koneksi. */
export const NETWORK_FAILURE_MESSAGE =
  'Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.';

/**
 * Label for a thrown submit failure. A Turnstile failure (script blocked,
 * widget error, timeout) is named as a security-check failure; anything
 * else thrown on the way to the server is a network failure. Matching is
 * on the error name so this module stays import-free: the Turnstile client
 * module is browser-only and must not be pulled in here.
 */
export function submitFailureMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'TurnstileError')
    return TURNSTILE_FAILURE_MESSAGE;
  return NETWORK_FAILURE_MESSAGE;
}

/**
 * Turns an auth failure into something a user can act on.
 *
 * Matching is on the message text because that is all Better Auth guarantees across versions;
 * status alone cannot tell "wrong password" from "email already taken". The fallback is
 * deliberately generic rather than technical — a raw English stack message is worse than
 * "Coba lagi".
 */
export function authErrorMessage(
  error: AuthErrorLike | null | undefined,
  mode: AuthMode,
): string {
  if (!error) return 'Terjadi kesalahan. Coba lagi.';

  if (error.status === 503)
    return 'Sinkronisasi cloud belum diaktifkan di server ini.';

  const text = (error.message ?? '').toLowerCase();

  if (text.includes('verifikasi keamanan')) {
    return TURNSTILE_FAILURE_MESSAGE;
  }
  if (text.includes('already exists') || text.includes('already registered')) {
    return 'Email ini sudah terdaftar. Coba masuk.';
  }
  if (
    text.includes('password') &&
    (text.includes('short') || text.includes('at least'))
  ) {
    return 'Password minimal 8 karakter.';
  }
  // Before the email-format check, deliberately: "invalid email or password" *contains* "invalid
  // email", so the other order would tell every failed sign-in that their address is malformed.
  if (
    text.includes('invalid email or password') ||
    text.includes('invalid credentials')
  ) {
    return mode === 'masuk'
      ? 'Email atau password salah.'
      : 'Email dan password tidak bisa dipakai.';
  }
  if (text.includes('invalid email') || text.includes('email is not valid')) {
    return 'Format email tidak sah.';
  }

  return 'Terjadi kesalahan. Coba lagi.';
}

/**
 * The one answer a reset request always gives, registered email or not.
 *
 * Anything more specific would let anyone probe which emails have accounts.
 */
export const RESET_REQUEST_SENT_MESSAGE =
  'Kalau email itu terdaftar, tautan atur ulang password sudah dikirim. Periksa kotak masuk dan folder spam. Tautan berlaku 1 jam.';

/**
 * Label for a failed reset request. Rate limit, disabled sync, and the
 * security check may be named plainly: none of them reveals whether the
 * email is registered.
 */
export function resetRequestErrorMessage(
  error: AuthErrorLike | null | undefined,
): string {
  if (error?.status === 429)
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (error?.status === 503)
    return 'Sinkronisasi cloud belum diaktifkan di server ini.';
  if ((error?.message ?? '').toLowerCase().includes('verifikasi keamanan'))
    return TURNSTILE_FAILURE_MESSAGE;
  return 'Terjadi kesalahan. Coba lagi.';
}

/** Indonesian label for a failed password reset (expired or reused link, weak password). */
export function resetPasswordErrorMessage(
  error: AuthErrorLike | null | undefined,
): string {
  if (!error) return 'Terjadi kesalahan. Coba lagi.';
  if (error.status === 503)
    return 'Sinkronisasi cloud belum diaktifkan di server ini.';
  if (error.status === 429)
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';

  const text = (error.message ?? '').toLowerCase();
  if (
    text.includes('invalid token') ||
    (text.includes('token') &&
      (text.includes('expired') || text.includes('invalid')))
  ) {
    return 'Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.';
  }
  if (
    text.includes('password') &&
    (text.includes('short') || text.includes('at least'))
  ) {
    return 'Password minimal 8 karakter.';
  }
  return 'Terjadi kesalahan. Coba lagi.';
}

/** What the sync panel says about the most recent round. */
export type SyncReason =
  'offline' | 'unauthenticated' | 'error' | 'local-data-unreadable';

/**
 * A short label for a finished round.
 *
 * `unauthenticated` is separated from the other failures because it needs a different action
 * from the user (sign in again) — showing it as a generic error would leave them stuck.
 */
export function syncStatusLabel(
  result:
    | { ok: true; uploaded: number; downloaded: number; deleted: number }
    | { ok: false; reason: SyncReason },
): string {
  if (result.ok) {
    const parts: string[] = [];
    if (result.uploaded > 0) parts.push(`${result.uploaded} dikirim`);
    if (result.downloaded > 0) parts.push(`${result.downloaded} diterima`);
    // Deletions are reported too: a round that only removed a document the user deleted on
    // another device did change something, and "tidak ada perubahan" would hide it.
    if (result.deleted > 0) parts.push(`${result.deleted} dihapus`);
    if (parts.length === 0) return 'Sudah sinkron — tidak ada perubahan.';
    return `Selesai: ${parts.join(', ')}.`;
  }

  switch (result.reason) {
    case 'offline':
      return 'Tidak ada koneksi ke server sinkronisasi.';
    case 'unauthenticated':
      return 'Sesi masuk sudah berakhir. Masuk lagi untuk melanjutkan.';
    case 'local-data-unreadable':
      return 'Data sinkronisasi di perangkat ini tidak bisa dibaca, jadi sinkronisasi dihentikan.';
    default:
      return 'Sinkronisasi gagal. Coba lagi.';
  }
}
