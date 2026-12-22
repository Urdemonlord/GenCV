import { describe, expect, it } from 'vitest';
import { siteName } from './job-meta';

describe('siteName', () => {
  it('maps known feed sources to display names', () => {
    expect(siteName('linkedin')).toBe('LinkedIn');
    expect(siteName('jobstreet')).toBe('JobStreet');
    expect(siteName('glints')).toBe('Glints');
    expect(siteName('indeed')).toBe('Indeed');
    expect(siteName('wellfound')).toBe('Wellfound');
    expect(siteName('remoteok')).toBe('Remote OK');
    expect(siteName('kalibrr')).toBe('Kalibrr');
    expect(siteName('kitalulus')).toBe('KitaLulus');
    expect(siteName('karir')).toBe('Karir.com');
    expect(siteName('pintarnya')).toBe('Pintarnya');
  });

  it('is case-insensitive and falls back for unknown sources', () => {
    expect(siteName('RemoteOK')).toBe('Remote OK');
    expect(siteName('')).toBe('Lainnya');
    expect(siteName('new_board')).toBe('New Board');
  });
});
