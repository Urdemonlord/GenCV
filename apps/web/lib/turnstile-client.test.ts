import { describe, expect, it } from 'vitest';
import {
  executeTurnstile,
  resolveTurnstileSiteKey,
  TurnstileError,
  TURNSTILE_SITE_KEY_FALLBACK,
  type TurnstileApi,
} from './turnstile-client';

const container = {} as HTMLElement;

function fakeApi(overrides: Partial<TurnstileApi>): TurnstileApi {
  return {
    render: () => 'widget-1',
    execute: () => {},
    reset: () => {},
    ...overrides,
  };
}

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

describe('executeTurnstile', () => {
  it('resolves with the token from the callback', async () => {
    const api = fakeApi({
      render: (_c, options) => {
        (options.callback as (token: string) => void)('token-abc');
        return 'widget-1';
      },
    });
    await expect(executeTurnstile(api, container, '0x4AAAAAAA')).resolves.toBe(
      'token-abc',
    );
  });

  it('wraps a synchronous render throw as TurnstileError', async () => {
    const api = fakeApi({
      render: () => {
        throw new Error('Invalid sitekey');
      },
    });
    await expect(
      executeTurnstile(api, container, 'bad-key'),
    ).rejects.toBeInstanceOf(TurnstileError);
  });

  it('wraps a synchronous execute throw as TurnstileError', async () => {
    const api = fakeApi({
      execute: () => {
        throw new Error('Widget not found');
      },
    });
    await expect(
      executeTurnstile(api, container, '0x4AAAAAAA'),
    ).rejects.toBeInstanceOf(TurnstileError);
  });

  it('rejects with TurnstileError when the challenge never answers', async () => {
    const api = fakeApi({});
    await expect(
      executeTurnstile(api, container, '0x4AAAAAAA', 10),
    ).rejects.toBeInstanceOf(TurnstileError);
  });
});
