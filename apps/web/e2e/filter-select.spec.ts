import { expect, test } from '@playwright/test';

test('dropdown filter custom: klik, keyboard, label gaji plain', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('/lowongan');

  const gaji = page.getByRole('button', { name: /^Filter gaji:/ });
  await expect(gaji).toContainText('Semua gaji');
  await gaji.click();
  const list = page.getByRole('listbox', { name: 'Filter gaji' });
  await expect(list.getByRole('option')).toHaveText([
    'Semua gaji',
    'Ada gaji',
    '5 juta ke atas',
    '10 juta ke atas',
  ]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(gaji).toContainText('5 juta ke atas');
  await expect(list).toBeHidden();

  // Escape menutup tanpa mengubah pilihan, fokus kembali ke tombol.
  await gaji.click();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(gaji).toBeFocused();
  await expect(gaji).toContainText('5 juta ke atas');

  // Panel kolom kanan tidak keluar viewport.
  const remote = page.getByRole('button', {
    name: /^Filter jangkauan remote:/,
  });
  await remote.click();
  const remoteList = page.getByRole('listbox', {
    name: 'Filter jangkauan remote',
  });
  const box = await remoteList.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(412);
  await remoteList
    .getByRole('option', { name: 'Remote satu negara saja' })
    .click();
  await expect(remote).toContainText('1 negara');

  // Label terpanjang terpilih tidak keluar tombol.
  const syarat = page.getByRole('button', { name: /^Filter syarat:/ });
  await syarat.click();
  await page
    .getByRole('listbox', { name: 'Filter syarat' })
    .getByRole('option', { name: 'Tanpa pengalaman' })
    .click();
  await expect(syarat).toContainText('Pemula');
  await expect(syarat).toHaveAccessibleName('Filter syarat: Tanpa pengalaman');
  const syaratFits = await syarat.evaluate((el) => {
    const span = el.querySelector('span');
    return span ? span.scrollWidth <= span.clientWidth : false;
  });
  expect(syaratFits).toBe(true);

  // Rotasi menyempit saat panel terbuka: buka di lebar besar, kecilkan
  // ke 412, panel tetap di dalam viewport.
  await page.setViewportSize({ width: 915, height: 412 });
  await remote.click();
  await page.setViewportSize({ width: 412, height: 915 });
  await page.waitForTimeout(300);
  const rotBox = await remoteList.boundingBox();
  expect(rotBox).not.toBeNull();
  expect(rotBox!.x).toBeGreaterThanOrEqual(0);
  expect(rotBox!.x + rotBox!.width).toBeLessThanOrEqual(412);
  await page.keyboard.press('Escape');

  // Label tombol filter utuh di lebar HP, tidak terpotong.
  for (const name of [
    'Filter cara kerja',
    'Filter jangkauan remote',
    'Filter tipe kerja',
    'Filter pengalaman',
    'Filter sumber',
    'Filter gaji',
    'Filter syarat',
  ]) {
    const btn = page.getByRole('button', { name: new RegExp(`^${name}:`) });
    const fits = await btn.evaluate((el) => {
      const span = el.querySelector('span');
      return span ? span.scrollWidth <= span.clientWidth : false;
    });
    expect(fits, name).toBe(true);
  }
});
