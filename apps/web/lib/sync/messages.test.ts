import { describe, expect, it } from 'vitest';
import {
  authErrorMessage,
  NETWORK_FAILURE_MESSAGE,
  resetPasswordErrorMessage,
  resetRequestErrorMessage,
  submitFailureMessage,
  syncStatusLabel,
  TURNSTILE_FAILURE_MESSAGE,
  type AuthMode,
} from './messages';

describe('authErrorMessage', () => {
  it('tells an existing account apart from a wrong password', () => {
    // The two need different advice: "sign in instead" versus "try again". Better Auth only
    // guarantees the message text, so that is what is matched.
    expect(authErrorMessage({ message: 'User already exists' }, 'daftar')).toBe(
      'Email ini sudah terdaftar. Coba masuk.',
    );
    expect(
      authErrorMessage({ message: 'Invalid email or password' }, 'masuk'),
    ).toBe('Email atau password salah.');
  });

  it('separates an unconfigured server from a user mistake', () => {
    // 503 is this deployment's fact, not something the user did; telling them their password is
    // wrong would send them round in circles.
    expect(
      authErrorMessage({ message: 'anything', status: 503 }, 'masuk'),
    ).toContain('belum diaktifkan');
  });

  it('says the password is too short rather than blaming the credentials', () => {
    expect(authErrorMessage({ message: 'Password too short' }, 'daftar')).toBe(
      'Password minimal 8 karakter.',
    );
  });

  it('falls back to a plain sentence instead of leaking a raw message', () => {
    // A stack-shaped English string in the UI is worse than admitting the error is unknown.
    const out = authErrorMessage(
      { message: 'FETCH_ERROR: unexpected token at 0x1f' },
      'masuk',
    );
    expect(out).toBe('Terjadi kesalahan. Coba lagi.');
    expect(out).not.toContain('0x1f');
  });

  it('handles a missing error object', () => {
    for (const mode of ['masuk', 'daftar'] as AuthMode[]) {
      expect(authErrorMessage(null, mode)).toBe(
        'Terjadi kesalahan. Coba lagi.',
      );
      expect(authErrorMessage(undefined, mode)).toBe(
        'Terjadi kesalahan. Coba lagi.',
      );
    }
  });
});

describe('syncStatusLabel', () => {
  it('says an idle round succeeded, rather than reporting zeros', () => {
    // "Selesai: ." or "0 dikirim" would read like a failure. Most rounds are idle.
    expect(
      syncStatusLabel({ ok: true, uploaded: 0, downloaded: 0, deleted: 0 }),
    ).toContain('tidak ada perubahan');
  });

  it('counts only what actually moved', () => {
    expect(
      syncStatusLabel({ ok: true, uploaded: 3, downloaded: 0, deleted: 0 }),
    ).toBe('Selesai: 3 dikirim.');
    expect(
      syncStatusLabel({ ok: true, uploaded: 0, downloaded: 2, deleted: 0 }),
    ).toBe('Selesai: 2 diterima.');
    expect(
      syncStatusLabel({ ok: true, uploaded: 1, downloaded: 2, deleted: 0 }),
    ).toBe('Selesai: 1 dikirim, 2 diterima.');
  });

  it('reports a round that only applied deletions', () => {
    // A document deleted on another device is the one outcome a user is most likely to ask
    // about, so reporting it as "tidak ada perubahan" would hide exactly the wrong thing.
    expect(
      syncStatusLabel({ ok: true, uploaded: 0, downloaded: 0, deleted: 1 }),
    ).toBe('Selesai: 1 dihapus.');
    expect(
      syncStatusLabel({ ok: true, uploaded: 0, downloaded: 0, deleted: 3 }),
    ).toBe('Selesai: 3 dihapus.');
  });

  it('tells the user to sign in again when the session expired', () => {
    // This is the one failure with an action attached, so it must not read like the others.
    expect(syncStatusLabel({ ok: false, reason: 'unauthenticated' })).toContain(
      'Masuk lagi',
    );
  });

  it('explains the unreadable-metadata stop', () => {
    expect(
      syncStatusLabel({ ok: false, reason: 'local-data-unreadable' }),
    ).toContain('tidak bisa dibaca');
  });

  it('has words for every failure reason', () => {
    const reasons = [
      'offline',
      'unauthenticated',
      'error',
      'local-data-unreadable',
    ] as const;
    for (const reason of reasons) {
      const label = syncStatusLabel({ ok: false, reason });
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toContain('undefined');
    }
  });
});

describe('resetPasswordErrorMessage', () => {
  it('tells an expired or reused link apart from a weak password', () => {
    expect(resetPasswordErrorMessage({ message: 'Invalid token' })).toContain(
      'kedaluwarsa',
    );
    expect(resetPasswordErrorMessage({ message: 'Password too short' })).toBe(
      'Password minimal 8 karakter.',
    );
  });

  it('names rate limiting and an unconfigured server plainly', () => {
    expect(resetPasswordErrorMessage({ status: 429 })).toContain(
      'Terlalu banyak',
    );
    expect(resetPasswordErrorMessage({ status: 503 })).toContain(
      'belum diaktifkan',
    );
  });

  it('falls back without leaking a raw message', () => {
    expect(resetPasswordErrorMessage({ message: 'boom 0x1f' })).toBe(
      'Terjadi kesalahan. Coba lagi.',
    );
    expect(resetPasswordErrorMessage(null)).toBe(
      'Terjadi kesalahan. Coba lagi.',
    );
  });
});

describe('resetRequestErrorMessage', () => {
  it('names a failed security check instead of a generic error', () => {
    expect(
      resetRequestErrorMessage({
        status: 403,
        message: 'Verifikasi keamanan gagal. Coba lagi.',
      }),
    ).toContain('Verifikasi keamanan gagal');
    expect(
      authErrorMessage(
        { status: 403, message: 'Verifikasi keamanan gagal. Coba lagi.' },
        'daftar',
      ),
    ).toContain('Verifikasi keamanan gagal');
  });

  it('keeps rate limit and generic failures apart', () => {
    expect(resetRequestErrorMessage({ status: 429 })).toContain(
      'Terlalu banyak',
    );
    expect(resetRequestErrorMessage({ message: 'boom' })).toBe(
      'Terjadi kesalahan. Coba lagi.',
    );
  });
});

describe('submitFailureMessage', () => {
  it('names a Turnstile failure as a security-check failure, not network', () => {
    // getTurnstileToken throwing used to land in the generic catch and tell
    // the user to check their connection when the captcha never loaded.
    const error = new Error('Turnstile unavailable');
    error.name = 'TurnstileError';
    expect(submitFailureMessage(error)).toBe(TURNSTILE_FAILURE_MESSAGE);
    expect(submitFailureMessage(error)).not.toContain('menghubungi server');
  });

  it('keeps the network wording for everything else thrown', () => {
    expect(submitFailureMessage(new TypeError('Failed to fetch'))).toBe(
      NETWORK_FAILURE_MESSAGE,
    );
    expect(submitFailureMessage(undefined)).toBe(NETWORK_FAILURE_MESSAGE);
  });
});
