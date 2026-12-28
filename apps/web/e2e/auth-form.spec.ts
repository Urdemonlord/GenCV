import { expect, test } from '@playwright/test';

/**
 * Regresi crash blur 29 Des 2026: onBlur membaca event.currentTarget.value di
 * dalam updater setFieldErrors. React men-null-kan currentTarget sesudah
 * handler selesai, updater jalan belakangan, TypeError, error boundary.
 * Blur email dan password harus menampilkan pesan validasi, bukan crash,
 * di mode masuk maupun daftar.
 */
test('blur email dan password tidak crash di mode masuk dan daftar', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/masuk');

  // Mode masuk: email tidak sah, lalu pindah fokus ke password.
  await page.getByLabel('Email').fill('bukan-email');
  await page.getByLabel('Password', { exact: true }).click();
  await expect(
    page.getByText('Format email belum benar, contoh nama@contoh.com.'),
  ).toBeVisible();

  // Mode masuk: password kosong, lalu pindah fokus keluar.
  await page.getByLabel('Email').click();
  await expect(page.getByText('Password wajib diisi.')).toBeVisible();

  // Mode daftar: password pendek kena aturan minimal 8 saat blur.
  await page
    .getByRole('button', { name: 'Belum punya akun? Buat akun' })
    .click();
  await page.getByLabel('Password', { exact: true }).fill('pendek');
  await page.getByLabel('Email').click();
  await expect(page.getByText('Password minimal 8 karakter.')).toBeVisible();

  // Mode daftar: email kosong kena pesan wajib saat blur.
  await page.getByLabel('Email').fill('');
  await page.getByLabel('Password', { exact: true }).click();
  await expect(page.getByText('Email wajib diisi.')).toBeVisible();

  // Form masih hidup: judul tetap ada, tidak ada error boundary, tidak ada
  // pageerror yang lolos.
  await expect(page.getByRole('heading', { name: 'Buat akun' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

/**
 * Kegagalan memuat Turnstile bukan kegagalan jaringan ke server sendiri.
 * Pesannya harus menyebut verifikasi keamanan, di lupa password dan daftar.
 */
test('Turnstile gagal dimuat disebut verifikasi keamanan, bukan jaringan', async ({
  page,
}) => {
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.abort(),
  );

  await page.goto('/lupa-password');
  await page.getByLabel('Email').fill('nama@contoh.com');
  await page.getByRole('button', { name: 'Kirim tautan' }).click();
  await expect(
    page.getByText(
      'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Tidak bisa menghubungi server.')).toHaveCount(0);

  await page.goto('/masuk?mode=daftar');
  await page.getByLabel('Email').fill('nama@contoh.com');
  await page.getByLabel('Password', { exact: true }).fill('password-panjang');
  await page.getByRole('button', { name: 'Buat akun' }).click();
  await expect(
    page.getByText(
      'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Tidak bisa menghubungi server.')).toHaveCount(0);
});
