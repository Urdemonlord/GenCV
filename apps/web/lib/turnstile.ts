/**
 * Cloudflare Turnstile check for the AI route, sign-up, password-reset requests, and the
 * public subscribe form. Active only when TURNSTILE_SECRET_KEY is set (with
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY on the client); otherwise every request passes, so local
 * dev without keys keeps working. With the secret set it fails closed: no token, a bad
 * token, or a siteverify error all reject. Sign-in is deliberately not protected, so
 * existing users are never locked out by a captcha outage.
 */

/** Better Auth paths that must carry a Turnstile token in the `x-turnstile-token` header. */
const TURNSTILE_AUTH_PATHS = new Set([
  '/api/auth/sign-up/email',
  '/api/auth/request-password-reset',
]);

export function authPathRequiresTurnstile(pathname: string): boolean {
  return TURNSTILE_AUTH_PATHS.has(pathname);
}

export async function verifyTurnstile(
  token: string | null,
  ip: string,
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip !== 'unknown') body.set('remoteip', ip);
    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body,
        cache: 'no-store',
      },
    );
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}
