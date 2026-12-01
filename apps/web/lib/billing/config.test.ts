import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getBillingConfig, isBillingConfigured } from './config';
import { panelFromEnv } from './server';

/**
 * Env validation at the billing trust boundary (Pakem findings 008 + 011, rule P8).
 *
 * The old code read the MeowPay variables with `!` (`process.env.MEOWPAY_HOST!.trim()`),
 * so a missing variable crashed with `TypeError: Cannot read properties of undefined
 * (reading 'trim')`, naming no variable. These tests assert the validated config module
 * instead: a missing variable fails fast with an error that names it.
 *
 * Same convention as `lib/sync/config.test.ts`: every case starts from a clean slate and
 * the originals are restored afterwards, so this file cannot change what a later test sees.
 * Mutation proof: on the old code this file is RED (no `getBillingConfig` export, and
 * `panelFromEnv()` throws the unnamed TypeError instead of a named error).
 */
const ENV_KEYS = ['MEOWPAY_HOST', 'MEOWPAY_KEY', 'MEOWPAY_WEBHOOK_SECRET', 'DATABASE_URL', 'BETTER_AUTH_SECRET'];

let saved: Record<string, string | undefined> = {};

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

/** Sync configured, so `isBillingConfigured` only depends on the MeowPay variables. */
function setSyncEnv() {
  process.env.DATABASE_URL = 'postgres://user:pass@localhost:5432/gencv-test';
  process.env.BETTER_AUTH_SECRET = 'x'.repeat(40);
}

function setMeowPayEnv() {
  process.env.MEOWPAY_HOST = 'https://panel.test';
  process.env.MEOWPAY_KEY = 'mpk_test';
  process.env.MEOWPAY_WEBHOOK_SECRET = 'whsec-test';
}

describe('getBillingConfig', () => {
  it('returns the trimmed values when all three variables are set', () => {
    process.env.MEOWPAY_HOST = '  https://panel.test/  ';
    process.env.MEOWPAY_KEY = '  mpk_test  ';
    process.env.MEOWPAY_WEBHOOK_SECRET = '  whsec-test  ';
    expect(getBillingConfig()).toEqual({ host: 'https://panel.test/', apiKey: 'mpk_test', webhookSecret: 'whsec-test' });
  });

  it('fails fast naming MEOWPAY_HOST when the host is missing', () => {
    setMeowPayEnv();
    delete process.env.MEOWPAY_HOST;
    expect(() => getBillingConfig()).toThrow(/MEOWPAY_HOST/);
  });

  it('fails fast naming MEOWPAY_KEY when the key is missing', () => {
    setMeowPayEnv();
    delete process.env.MEOWPAY_KEY;
    expect(() => getBillingConfig()).toThrow(/MEOWPAY_KEY/);
  });

  it('fails fast naming MEOWPAY_WEBHOOK_SECRET when the secret is missing', () => {
    setMeowPayEnv();
    delete process.env.MEOWPAY_WEBHOOK_SECRET;
    expect(() => getBillingConfig()).toThrow(/MEOWPAY_WEBHOOK_SECRET/);
  });

  it('names every missing variable when none are set', () => {
    const message = (() => {
      try {
        getBillingConfig();
      } catch (error) {
        return (error as Error).message;
      }
      return '';
    })();
    expect(message).toContain('MEOWPAY_HOST');
    expect(message).toContain('MEOWPAY_KEY');
    expect(message).toContain('MEOWPAY_WEBHOOK_SECRET');
  });

  it('treats a blank value as missing', () => {
    setMeowPayEnv();
    process.env.MEOWPAY_HOST = '   ';
    expect(() => getBillingConfig()).toThrow(/MEOWPAY_HOST/);
  });
});

describe('isBillingConfigured', () => {
  it('is false when any MeowPay variable is missing', () => {
    setSyncEnv();
    setMeowPayEnv();
    delete process.env.MEOWPAY_WEBHOOK_SECRET;
    expect(isBillingConfigured()).toBe(false);
  });

  it('is true when sync and all three MeowPay variables are set', () => {
    setSyncEnv();
    setMeowPayEnv();
    expect(isBillingConfigured()).toBe(true);
  });

  it('is false when sync is not configured even if the MeowPay variables are set', () => {
    setMeowPayEnv();
    expect(isBillingConfigured()).toBe(false);
  });
});

describe('panelFromEnv', () => {
  it('fails fast naming MEOWPAY_HOST when the host is missing, not with a bare TypeError', () => {
    setMeowPayEnv();
    delete process.env.MEOWPAY_HOST;
    expect(() => panelFromEnv()).toThrow(/MEOWPAY_HOST/);
    expect(() => panelFromEnv()).not.toThrow(/Cannot read properties of undefined/);
  });

  it('fails fast naming MEOWPAY_KEY when the key is missing', () => {
    setMeowPayEnv();
    delete process.env.MEOWPAY_KEY;
    expect(() => panelFromEnv()).toThrow(/MEOWPAY_KEY/);
  });

  it('builds a panel when the variables are set', () => {
    setMeowPayEnv();
    const panel = panelFromEnv();
    expect(typeof panel.createOrderUnique).toBe('function');
    expect(typeof panel.getOrder).toBe('function');
  });
});
