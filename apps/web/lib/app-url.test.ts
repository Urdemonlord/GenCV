import { describe, expect, it } from 'vitest';
import { APP_URL_FALLBACK, resolveAppUrl } from './app-url';

describe('resolveAppUrl', () => {
  it('falls back to the production origin when the build env is missing', () => {
    // The 29 Dec 2026 failure: a build without NEXT_PUBLIC_APP_URL shipped
    // localhost canonicals. Production must never resolve to localhost.
    expect(resolveAppUrl(undefined, undefined, 'production')).toBe(
      APP_URL_FALLBACK,
    );
    expect(resolveAppUrl('', undefined, 'production')).toBe(APP_URL_FALLBACK);
    expect(resolveAppUrl('  ', undefined, 'production')).toBe(APP_URL_FALLBACK);
    expect(APP_URL_FALLBACK).toBe('https://ayokerja.meowlabs.id');
  });

  it('prefers an explicit env origin so previews keep their own URL', () => {
    expect(
      resolveAppUrl(
        'https://gen-cv-web-abc123.vercel.app',
        undefined,
        'production',
      ),
    ).toBe('https://gen-cv-web-abc123.vercel.app');
    expect(
      resolveAppUrl('https://ayokerja.meowlabs.id/', undefined, 'production'),
    ).toBe('https://ayokerja.meowlabs.id');
  });

  it('uses the Vercel production domain before the built-in fallback', () => {
    expect(resolveAppUrl(undefined, 'ayokerja.meowlabs.id', 'production')).toBe(
      'https://ayokerja.meowlabs.id',
    );
  });

  it('keeps localhost only for local development', () => {
    expect(resolveAppUrl(undefined, undefined, 'development')).toBe(
      'http://localhost:3000',
    );
    expect(
      resolveAppUrl('http://localhost:3200', undefined, 'development'),
    ).toBe('http://localhost:3200');
  });
});

describe('normalizeOrigin via resolveAppUrl', () => {
  it('gives a bare explicit host its https scheme', () => {
    expect(resolveAppUrl('ayokerja.meowlabs.id', undefined, 'production')).toBe(
      'https://ayokerja.meowlabs.id',
    );
  });

  it('strips every trailing slash, not just one', () => {
    expect(
      resolveAppUrl('https://ayokerja.meowlabs.id//', undefined, 'production'),
    ).toBe('https://ayokerja.meowlabs.id');
    expect(
      resolveAppUrl('ayokerja.meowlabs.id///', undefined, 'production'),
    ).toBe('https://ayokerja.meowlabs.id');
  });

  it('keeps bare localhost on http', () => {
    expect(resolveAppUrl('localhost:3200', undefined, 'development')).toBe(
      'http://localhost:3200',
    );
  });

  it('treats scheme and localhost case-insensitively', () => {
    expect(
      resolveAppUrl('HTTPS://ayokerja.meowlabs.id', undefined, 'production'),
    ).toBe('https://ayokerja.meowlabs.id');
    expect(resolveAppUrl('LOCALHOST:3200', undefined, 'development')).toBe(
      'http://localhost:3200',
    );
  });

  it('lowercases an uppercase host after the scheme', () => {
    expect(
      resolveAppUrl('https://AYOKERJA.MEOWLABS.ID', undefined, 'production'),
    ).toBe('https://ayokerja.meowlabs.id');
    expect(resolveAppUrl('AYOKERJA.MEOWLABS.ID', undefined, 'production')).toBe(
      'https://ayokerja.meowlabs.id',
    );
  });

  it('stops host lowercasing at query and fragment', () => {
    expect(
      resolveAppUrl(
        'https://AYOKERJA.MEOWLABS.ID?Ref=ABC#Top',
        undefined,
        'production',
      ),
    ).toBe('https://ayokerja.meowlabs.id?Ref=ABC#Top');
  });

  it('lowercases only the host after the last @', () => {
    expect(
      resolveAppUrl(
        'https://User:Pass@AYOKERJA.MEOWLABS.ID',
        undefined,
        'production',
      ),
    ).toBe('https://User:Pass@ayokerja.meowlabs.id');
  });

  it('keeps bare 127.0.0.1 on http', () => {
    expect(resolveAppUrl('127.0.0.1:3200', undefined, 'development')).toBe(
      'http://127.0.0.1:3200',
    );
  });
});
