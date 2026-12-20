import { describe, expect, it } from 'vitest';
import { parseApplications, serializeApplications } from './applications';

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
});
