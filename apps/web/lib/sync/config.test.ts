import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { authBaseUrl, isSyncConfigured, trustedOrigins } from './config';

/**
 * These read process env, so every case starts from a clean slate.
 *
 * Clearing *before* each case, not just after, is the part that matters: `NEXT_PUBLIC_APP_URL`
 * is present in a real build environment, so "no origin is configured" would otherwise be
 * asserting that a configured origin is ignored — a test that passes locally and fails exactly
 * where it is meant to run. The originals are restored afterwards so this file cannot change
 * what a later test sees.
 */
const ENV_KEYS = [
  'BETTER_AUTH_URL',
  'NEXT_PUBLIC_APP_URL',
  'VERCEL_URL',
  'DATABASE_URL',
  'BETTER_AUTH_SECRET',
  'NODE_ENV',
];

let saved: Record<string, string | undefined> = {};

// NODE_ENV is read-only in the Node types; the cast is the test-only way in.
const setNodeEnv = (value: string) => {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
};

beforeEach(() => {
  saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('trustedOrigins', () => {
  it('trusts the configured base URL', () => {
    process.env.BETTER_AUTH_URL = 'https://gencv.meowlabs.id';
    expect(trustedOrigins()).toContain('https://gencv.meowlabs.id');
  });

  it('trusts the preview deployment it is actually running on', () => {
    // A preview serves from its own hostname. Without this, the browser sends that origin,
    // Better Auth compares it against the production base URL, and every sign-in on previews is
    // rejected — the one place the flow most needs testing.
    process.env.NEXT_PUBLIC_APP_URL = 'https://gencv.meowlabs.id';
    process.env.VERCEL_URL = 'gen-cv-web-abc123.vercel.app';

    const origins = trustedOrigins();
    expect(origins).toContain('https://gencv.meowlabs.id');
    expect(origins).toContain('https://gen-cv-web-abc123.vercel.app');
  });

  it('trusts the exact deployment hostname, not every Vercel deployment', () => {
    // A `*.vercel.app` wildcard would trust any deployment anyone on the internet can create,
    // which is most of what the origin check exists to prevent. `VERCEL_URL` is set by the
    // platform to this deployment only, so the wildcard is not needed.
    process.env.VERCEL_URL = 'gen-cv-web-abc123.vercel.app';
    const origins = trustedOrigins();

    expect(origins.every((origin) => !origin.includes('*'))).toBe(true);
    // The production fallback origin rides along; the deployment's own
    // hostname is what keeps preview sign-in working.
    expect(origins).toContain('https://gen-cv-web-abc123.vercel.app');
    expect(origins).toContain('https://ayokerja.meowlabs.id');
  });

  it('falls back to the production origin when no origin is configured', () => {
    // A runtime that forgets NEXT_PUBLIC_APP_URL must not become a localhost
    // auth base behind the production proxy (29 Dec 2026). Meaningful only
    // because the environment is cleared before this case runs.
    setNodeEnv('production');
    expect(trustedOrigins()).toEqual(['https://ayokerja.meowlabs.id']);
  });

  it('does not double-prefix a VERCEL_URL that already carries a scheme', () => {
    // Documented behaviour is a bare hostname, but a value that already carries a scheme should
    // not silently become `https://https://…` — an origin that can never match anything.
    process.env.VERCEL_URL = 'https://gen-cv-web-abc123.vercel.app';
    expect(trustedOrigins()).not.toContain(
      'https://https://gen-cv-web-abc123.vercel.app',
    );
  });
});

describe('authBaseUrl', () => {
  it('prefers an explicit preview origin over the production fallback', () => {
    setNodeEnv('production');
    process.env.NEXT_PUBLIC_APP_URL = 'https://gen-cv-web-abc123.vercel.app';
    expect(authBaseUrl()).toBe('https://gen-cv-web-abc123.vercel.app');

    process.env.BETTER_AUTH_URL = 'https://preview.example.com/';
    expect(authBaseUrl()).toBe('https://preview.example.com');
  });

  it('falls back to production, never localhost, when env is missing', () => {
    setNodeEnv('production');
    expect(authBaseUrl()).toBe('https://ayokerja.meowlabs.id');
  });

  it('leaves local development to Better Auth inference', () => {
    setNodeEnv('development');
    expect(authBaseUrl()).toBeUndefined();
  });
});

describe('isSyncConfigured', () => {
  it('requires both a database and a long enough secret', () => {
    process.env.DATABASE_URL = 'postgres://host/db';
    process.env.BETTER_AUTH_SECRET = 'x'.repeat(32);
    expect(isSyncConfigured()).toBe(true);

    process.env.BETTER_AUTH_SECRET = 'short';
    expect(isSyncConfigured()).toBe(false);

    delete process.env.DATABASE_URL;
    process.env.BETTER_AUTH_SECRET = 'x'.repeat(32);
    expect(isSyncConfigured()).toBe(false);
  });

  it('stays off while the environment is empty', () => {
    expect(isSyncConfigured()).toBe(false);
  });
});
