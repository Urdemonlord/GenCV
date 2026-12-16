import { randomUUID } from 'node:crypto';

/**
 * Transactional email through IRIS, the Meow Labs mail service.
 *
 * IRIS owns the sender, subject, and body: callers send a template id, a recipient, and an
 * action URL whose host must match the app registered in IRIS (`IRIS_INTEGRATION_APPS`).
 * That is deliberate. This app cannot invent email copy or point a reset link at another
 * host, and the API key scope (`email:template:auth.recovery`) only allows this template.
 *
 * Env: `IRIS_EMAIL_API_URL` (base, no path) and `IRIS_EMAIL_API_KEY` (Bearer). Without both,
 * sending is skipped and reported as `false` instead of throwing: a password-reset request
 * must answer the same way whether the email is registered or not, so a mail outage must
 * never turn into a distinguishable error response.
 */

export const IRIS_EMAIL_API_URL_ENV = 'IRIS_EMAIL_API_URL';
export const IRIS_EMAIL_API_KEY_ENV = 'IRIS_EMAIL_API_KEY';

/** Template registered for this app in IRIS. Scope on the key is `email:template:auth.recovery`. */
export const RESET_PASSWORD_TEMPLATE_ID = 'auth.recovery';

const SEND_TIMEOUT_MS = 10_000;

export function isEmailConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env[IRIS_EMAIL_API_URL_ENV]?.trim() && env[IRIS_EMAIL_API_KEY_ENV]?.trim(),
  );
}

export interface SendResetPasswordEmailInput {
  email: string;
  /** Full reset URL from Better Auth. Contains the token: never log it. */
  url: string;
}

/**
 * Sends the reset email. Returns true only when IRIS accepted it.
 *
 * Never throws and never logs the URL or token. The caller (Better Auth's
 * `sendResetPassword`) must not fail the request either way, or registered emails would
 * answer differently from unregistered ones.
 */
export async function sendResetPasswordEmail(
  input: SendResetPasswordEmailInput,
  fetchImpl: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const base = env[IRIS_EMAIL_API_URL_ENV]?.trim().replace(/\/+$/, '');
  const apiKey = env[IRIS_EMAIL_API_KEY_ENV]?.trim();
  if (!base || !apiKey) {
    console.error(
      'Email reset password dilewati: IRIS_EMAIL_API_URL/IRIS_EMAIL_API_KEY belum diatur.',
    );
    return false;
  }

  try {
    const response = await fetchImpl(`${base}/api/v1/integrations/email`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        // IRIS deduplicates retries on this key, so one reset request sends at most one email.
        'idempotency-key': randomUUID(),
      },
      body: JSON.stringify({
        template_id: RESET_PASSWORD_TEMPLATE_ID,
        recipient: input.email,
        action_url: input.url,
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(
        `Email reset password gagal: IRIS menjawab ${response.status}.`,
      );
      return false;
    }
    return true;
  } catch {
    console.error('Email reset password gagal: IRIS tidak bisa dihubungi.');
    return false;
  }
}
