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
});
