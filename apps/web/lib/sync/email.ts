import { randomUUID } from 'node:crypto';

/**
 * Transactional email through IRIS, the Meow Labs mail service.
 *
 * IRIS owns the sender, subject, and body: callers send a template id, a recipient, and an
 * action URL whose host must match the app registered in IRIS (`IRIS_INTEGRATION_APPS`).
 * That is deliberate. This app cannot invent email copy or point a link at another host.
 * The API key needs one scope per template (`email:template:<template-id>`); a template
 * the key cannot send is refused by IRIS and reported here as `false`.
 *
 * Env: `IRIS_EMAIL_API_URL` (base, no path) and `IRIS_EMAIL_API_KEY` (Bearer). Without both,
 * sending is skipped and reported as `false` instead of throwing: auth and subscribe
 * requests must answer the same way whether the email is registered or not, so a mail
 * outage must never turn into a distinguishable error response.
 */

export const IRIS_EMAIL_API_URL_ENV = 'IRIS_EMAIL_API_URL';
export const IRIS_EMAIL_API_KEY_ENV = 'IRIS_EMAIL_API_KEY';

/** Templates registered for this app in IRIS. */
export const RESET_PASSWORD_TEMPLATE_ID = 'auth.recovery';
export const SUBSCRIBE_CONFIRM_TEMPLATE_ID = 'auth.subscribe';
export const JOBS_DIGEST_TEMPLATE_ID = 'jobs.digest';

const SEND_TIMEOUT_MS = 10_000;

export function isEmailConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env[IRIS_EMAIL_API_URL_ENV]?.trim() && env[IRIS_EMAIL_API_KEY_ENV]?.trim(),
  );
}

export interface SendIrisEmailInput {
  templateId: string;
  email: string;
  /** Full action URL on the registered host. May contain a token: never log it. */
  url: string;
  /**
   * IRIS deduplicates retries on this key. Defaults to a fresh UUID; pass a deterministic
   * key when a rerun of the same send must not deliver twice (weekly digest).
   */
  idempotencyKey?: string;
  /** Short Indonesian label for log lines, e.g. "reset password". */
  label: string;
  /**
   * Isi dinamis untuk template berpenanda {{body}}, contoh daftar lowongan
   * digest. Template tanpa penanda menolaknya di IRIS.
   */
  bodyText?: string;
}

/**
 * Sends one template email. Returns true only when IRIS accepted it.
 *
 * Never throws and never logs the URL or token. Callers must not fail the user request
 * either way, or registered emails would answer differently from unregistered ones.
 */
export async function sendIrisEmail(
  input: SendIrisEmailInput,
  fetchImpl: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const base = env[IRIS_EMAIL_API_URL_ENV]?.trim().replace(/\/+$/, '');
  const apiKey = env[IRIS_EMAIL_API_KEY_ENV]?.trim();
  if (!base || !apiKey) {
    console.error(
      `Email ${input.label} dilewati: IRIS_EMAIL_API_URL/IRIS_EMAIL_API_KEY belum diatur.`,
    );
    return false;
  }

  try {
    const response = await fetchImpl(`${base}/api/v1/integrations/email`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        'idempotency-key': input.idempotencyKey ?? randomUUID(),
      },
      body: JSON.stringify({
        template_id: input.templateId,
        recipient: input.email,
        action_url: input.url,
        ...(input.bodyText ? { body_text: input.bodyText } : {}),
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(
        `Email ${input.label} gagal: IRIS menjawab ${response.status}.`,
      );
      return false;
    }
    return true;
  } catch {
    console.error(`Email ${input.label} gagal: IRIS tidak bisa dihubungi.`);
    return false;
  }
}

export interface SendResetPasswordEmailInput {
  email: string;
  /** Full reset URL from Better Auth. Contains the token: never log it. */
  url: string;
}

export async function sendResetPasswordEmail(
  input: SendResetPasswordEmailInput,
  fetchImpl: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  return sendIrisEmail(
    {
      templateId: RESET_PASSWORD_TEMPLATE_ID,
      email: input.email,
      url: input.url,
      label: 'reset password',
    },
    fetchImpl,
    env,
  );
}
