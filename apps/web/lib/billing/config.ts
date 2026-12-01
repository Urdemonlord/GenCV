import { isSyncConfigured } from '@/lib/sync/config';

/** Name of the env variable holding the MeowPay panel URL. */
export const MEOWPAY_HOST_ENV = 'MEOWPAY_HOST';

/** Name of the env variable holding the MeowPay panel API key. */
export const MEOWPAY_KEY_ENV = 'MEOWPAY_KEY';

/** Name of the env variable holding the MeowPay webhook signing secret. */
export const MEOWPAY_WEBHOOK_SECRET_ENV = 'MEOWPAY_WEBHOOK_SECRET';

/** Validated MeowPay credentials. A blank value counts as missing. */
export interface BillingConfig {
  host: string;
  apiKey: string;
  webhookSecret: string;
}

/**
 * Credit sales need accounts (the sync database and Better Auth) and a MeowPay panel key.
 * Without all of them, AI stays free under the per-IP limits and the credit routes answer 503.
 */
export function isBillingConfigured(): boolean {
  return Boolean(
    isSyncConfigured() &&
      process.env[MEOWPAY_HOST_ENV]?.trim() &&
      process.env[MEOWPAY_KEY_ENV]?.trim() &&
      process.env[MEOWPAY_WEBHOOK_SECRET_ENV]?.trim(),
  );
}

/**
 * The validated billing config (Pakem rule P8: env is input, read it through a validated
 * config module, never with a non-null assertion). Billing is optional, so this throws
 * only when billing code actually runs without its variables, naming every missing one,
 * instead of crashing later with a bare TypeError. Callers that only want to know whether
 * billing is on use `isBillingConfigured()` and answer 503.
 */
export function getBillingConfig(): BillingConfig {
  const host = process.env[MEOWPAY_HOST_ENV]?.trim() || undefined;
  const apiKey = process.env[MEOWPAY_KEY_ENV]?.trim() || undefined;
  const webhookSecret = process.env[MEOWPAY_WEBHOOK_SECRET_ENV]?.trim() || undefined;
  if (!host || !apiKey || !webhookSecret) {
    const missing = [
      host ? null : MEOWPAY_HOST_ENV,
      apiKey ? null : MEOWPAY_KEY_ENV,
      webhookSecret ? null : MEOWPAY_WEBHOOK_SECRET_ENV,
    ]
      .filter((name): name is string => name !== null)
      .join(', ');
    throw new Error(`Billing is not configured: missing ${missing} (set the MeowPay variables to enable credit purchases)`);
  }
  return { host, apiKey, webhookSecret };
}
