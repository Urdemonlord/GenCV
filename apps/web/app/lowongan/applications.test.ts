import { describe, expect, it } from 'vitest';
import {
  displayStatus,
  parseApplications,
  serializeApplications,
  trackedApplicationUrls,
} from './applications';

describe('status lamaran', () => {
  it('mengurai status yang dikenal saja', () => {
    const map = parseApplications(
      JSON.stringify({
        'https://example.com/1': 'melamar',
        'https://example.com/2': 'ngawur',
        'https://example.com/3': 42,
      }),
    );
    expect([...map.entries()]).toEqual([['https://example.com/1', 'melamar']]);
  });

  it('isi rusak jadi kosong, bukan error', () => {
    expect(parseApplications('bukan json').size).toBe(0);
    expect(parseApplications(null).size).toBe(0);
  });

  it('bolak balik simpan dan baca', () => {
    const map = new Map([['https://example.com/1', 'dipanggil' as const]]);
    expect(parseApplications(serializeApplications(map))).toEqual(map);
  });

  it('bookmark sumber kebenaran tersimpan, status lama tidak mengalahkan', () => {
    // Status lama tersimpan, bookmark dicabut: tidak tampil tersimpan.
    expect(displayStatus('tersimpan', false)).toBe('');
    // Bookmark ada, tanpa status lama: tampil tersimpan.
    expect(displayStatus(undefined, true)).toBe('tersimpan');
    // Keduanya ada: tetap tersimpan.
    expect(displayStatus('tersimpan', true)).toBe('tersimpan');
    // Tidak ada keduanya: kosong.
    expect(displayStatus(undefined, false)).toBe('');
  });

  it('status lain tidak berubah oleh bookmark', () => {
    expect(displayStatus('melamar', true)).toBe('melamar');
    expect(displayStatus('melamar', false)).toBe('melamar');
    expect(displayStatus('diterima', false)).toBe('diterima');
  });

  it('kunci lama tersimpan tidak masuk lamaran terlacak', () => {
    const map = new Map([
      ['https://example.com/1', 'tersimpan' as const],
      ['https://example.com/2', 'melamar' as const],
      ['https://example.com/3', 'dipanggil' as const],
    ]);
    expect([...trackedApplicationUrls(map)]).toEqual([
      'https://example.com/2',
      'https://example.com/3',
    ]);
    // Hitungan Lamaran Saya: terlacak gabung bookmark, kunci lama
    // tanpa bookmark tidak terhitung.
    const saved = new Set(['https://example.com/3']);
    expect(new Set([...trackedApplicationUrls(map), ...saved]).size).toBe(2);
  });
});
