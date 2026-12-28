import { describe, expect, it } from 'vitest';
import {
  SUBSCRIBE_FAILURE_MESSAGE,
  authErrorField,
  passwordToggleLabel,
  validateEmail,
  validatePassword,
} from './form-ux';

describe('validasi inline email', () => {
  it('kosong wajib diisi', () => {
    expect(validateEmail('')).toBe('Email wajib diisi.');
    expect(validateEmail('   ')).toBe('Email wajib diisi.');
  });
  it('format salah pesan spesifik', () => {
    expect(validateEmail('bukan-email')).toContain('Format email');
    expect(validateEmail('a@b')).toContain('Format email');
  });
  it('format benar lolos', () => {
    expect(validateEmail('nama@contoh.com')).toBeUndefined();
  });
});

describe('validasi inline kata sandi', () => {
  const pendek = 'x'.repeat(3);
  const panjang = 'x'.repeat(10);
  it('kosong wajib diisi', () => {
    expect(validatePassword('', 'masuk')).toBe('Password wajib diisi.');
  });
  it('daftar minimal 8 karakter', () => {
    expect(validatePassword(pendek, 'daftar')).toBe(
      'Password minimal 8 karakter.',
    );
    expect(validatePassword(panjang, 'daftar')).toBeUndefined();
  });
  it('masuk tidak menuntut panjang, password lama tetap bisa dicoba', () => {
    expect(validatePassword(pendek, 'masuk')).toBeUndefined();
  });
});

describe('pemetaan error auth ke field', () => {
  it('sudah terdaftar dan format email menempel ke email', () => {
    expect(authErrorField('Email ini sudah terdaftar. Coba masuk.')).toBe(
      'email',
    );
    expect(authErrorField('Format email tidak sah.')).toBe('email');
  });
  it('password minimal menempel ke password', () => {
    expect(authErrorField('Password minimal 8 karakter.')).toBe('password');
  });
  it('error ambigu tetap error form, tidak menyiratkan email benar', () => {
    expect(authErrorField('Email atau password salah.')).toBeNull();
    expect(authErrorField('Email dan password tidak bisa dipakai.')).toBeNull();
    expect(authErrorField('Terjadi kesalahan. Coba lagi.')).toBeNull();
  });
});

describe('tombol lihat password', () => {
  it('label berganti sesuai keadaan', () => {
    expect(passwordToggleLabel(false)).toBe('Lihat password');
    expect(passwordToggleLabel(true)).toBe('Sembunyikan password');
  });
});

describe('kegagalan subscribe', () => {
  it('wording netral, tidak mengklaim jaringan, tidak membocorkan status', () => {
    expect(SUBSCRIBE_FAILURE_MESSAGE).not.toContain('jaringan');
    expect(SUBSCRIBE_FAILURE_MESSAGE).not.toContain('terdaftar');
    expect(SUBSCRIBE_FAILURE_MESSAGE).toContain('Coba lagi');
  });
});
