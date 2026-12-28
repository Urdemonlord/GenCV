import { describe, expect, it } from 'vitest';
import {
  resolveTurnstileSiteKey,
  TURNSTILE_SITE_KEY_FALLBACK,
} from './turnstile-client';

describe('resolveTurnstileSiteKey', () => {
  it('falls back to the public production key when the build env is missing', () => {
    expect(resolveTurnstileSiteKey(undefined)).toBe(
      TURNSTILE_SITE_KEY_FALLBACK,
    );
    expect(resolveTurnstileSiteKey('')).toBe(TURNSTILE_SITE_KEY_FALLBACK);
    expect(resolveTurnstileSiteKey('  ')).toBe(TURNSTILE_SITE_KEY_FALLBACK);
  });

  it('prefers the env key so the widget can rotate without a code change', () => {
    expect(resolveTurnstileSiteKey('0x4AAAAAAA')).toBe('0x4AAAAAAA');
  });

  it('fallback is a real site key shape, not a grepped bundle substring', () => {
    // Real Turnstile site keys start with 0x4AAAA. The 29 Dec 2026 fallback
    // was a wasm substring (0x4AaK...) and every protected form failed.
    expect(TURNSTILE_SITE_KEY_FALLBACK).toMatch(/^0x4AAAA[A-Za-z0-9_-]+$/);
  });
});
