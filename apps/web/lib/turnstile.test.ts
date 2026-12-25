import { afterEach, describe, expect, it, vi } from 'vitest';
import { authPathRequiresTurnstile, verifyTurnstile } from './turnstile';

describe('authPathRequiresTurnstile', () => {
  it('sign-up and password-reset requests require a token', () => {
    expect(authPathRequiresTurnstile('/api/auth/sign-up/email')).toBe(true);
    expect(authPathRequiresTurnstile('/api/auth/request-password-reset')).toBe(
      true,
    );
  });

  it('sign-in and other auth paths stay captcha-free', () => {
    expect(authPathRequiresTurnstile('/api/auth/sign-in/email')).toBe(false);
    expect(authPathRequiresTurnstile('/api/auth/get-session')).toBe(false);
    expect(authPathRequiresTurnstile('/api/auth/sign-out')).toBe(false);
  });
});

describe('verifyTurnstile', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('passes everything when no secret is configured (local dev)', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');
    await expect(verifyTurnstile(null, '203.0.113.9')).resolves.toBe(true);
  });

  it('fails closed with a secret and no token', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret');
    await expect(verifyTurnstile(null, '203.0.113.9')).resolves.toBe(false);
  });

  it('accepts a token siteverify approves', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret');
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ success: true }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(verifyTurnstile('good-token', '203.0.113.9')).resolves.toBe(
      true,
    );
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get('response')).toBe('good-token');
    expect(body.get('remoteip')).toBe('203.0.113.9');
  });

  it('rejects a token siteverify refuses', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ success: false })),
    );
    await expect(verifyTurnstile('bad-token', '203.0.113.9')).resolves.toBe(
      false,
    );
  });

  it('fails closed when siteverify is unreachable', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    await expect(verifyTurnstile('good-token', '203.0.113.9')).resolves.toBe(
      false,
    );
  });
});
