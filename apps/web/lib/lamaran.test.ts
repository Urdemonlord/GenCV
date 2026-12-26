import { describe, expect, it } from 'vitest';
import {
  isLamaranConfigured,
  isLamaranOwner,
  isLamaranTokenAuthorized,
  parseLamaranInput,
  parseLamaranStatus,
} from './lamaran';

describe('gerbang lamaran', () => {
  it('token hanya cocok persis sebagai Bearer', () => {
    const env = { LAMARAN_TOKEN: 'rahasia-scan' };
    expect(isLamaranTokenAuthorized('Bearer rahasia-scan', env)).toBe(true);
    expect(isLamaranTokenAuthorized('Bearer salah', env)).toBe(false);
    expect(isLamaranTokenAuthorized('rahasia-scan', env)).toBe(false);
    expect(isLamaranTokenAuthorized('Bearer rahasia-scan', {})).toBe(false);
  });

  it('pemilik hanya email env, tidak peka huruf besar', () => {
    const env = { LAMARAN_OWNER_EMAIL: 'Pemilik@Contoh.id' };
    expect(isLamaranOwner('pemilik@contoh.id', env)).toBe(true);
    expect(isLamaranOwner('orang@contoh.id', env)).toBe(false);
    expect(isLamaranOwner('pemilik@contoh.id', {})).toBe(false);
    expect(isLamaranOwner(null, env)).toBe(false);
  });

  it('tanpa env, fitur mati', () => {
    expect(isLamaranConfigured({})).toBe(false);
    expect(isLamaranConfigured({ LAMARAN_TOKEN: 'x' })).toBe(true);
  });
});

describe('parseLamaranInput', () => {
  const valid = {
    jobUrl: 'https://jobs.ashbyhq.com/contoh/123',
    company: 'Contoh',
    title: 'Forward Deployed Engineer',
    location: 'Remote - Global',
    ats: 'ashby',
    score: 80,
    reasons: ['+40 role FDE'],
    domicileNote: 'Global, fully remote',
  };

  it('menerima kandidat scan dan default antre', () => {
    expect(parseLamaranInput(valid)).toMatchObject({
      company: 'Contoh',
      score: 80,
      status: 'antre',
    });
  });

  it('field opsional kosong diterima', () => {
    expect(
      parseLamaranInput({ ...valid, location: '', ats: '', domicileNote: '' }),
    ).toMatchObject({ location: '', ats: '', domicileNote: '' });
  });

  it('menolak URL bukan https dan status asing', () => {
    expect(
      parseLamaranInput({ ...valid, jobUrl: 'http://contoh.id/1' }),
    ).toBeNull();
    expect(
      parseLamaranInput({ ...valid, status: 'terkirim-sekali' }),
    ).toBeNull();
    expect(parseLamaranInput({ ...valid, score: -1 })).toBeNull();
    expect(
      parseLamaranInput({ ...valid, reasons: ['x'.repeat(201)] }),
    ).toBeNull();
  });

  it('status tracking hanya dari daftar', () => {
    expect(parseLamaranStatus('siap')).toBe('siap');
    expect(parseLamaranStatus('diterima')).toBeNull();
  });
});
