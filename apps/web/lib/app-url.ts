/**
 * Public origin of the app, with the production origin as built-in fallback.
 *
 * Same pattern as the Turnstile site key: the production origin is public by
 * design, so a build or runtime that forgets NEXT_PUBLIC_APP_URL must not
 * silently fall back to localhost. That mismatch shipped canonical URLs and
 * an auth base URL pointing at localhost on 29 Dec 2026. An explicit env
 * value still wins, so preview deployments keep their own origin.
 */
export const APP_URL_FALLBACK = 'https://ayokerja.meowlabs.id';

/**
 * Resolve the app origin: explicit env first, then the Vercel production
 * domain when the platform provides one, then the production fallback.
 * Local dev keeps localhost so canonicals and auth redirects stay local
 * while developing; every other environment gets the real origin.
 */
export function resolveAppUrl(
  explicit: string | undefined,
  vercelProductionUrl?: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  const trimmed = explicit?.trim().replace(/\/$/, '');
  if (trimmed) return trimmed;
  const vercel = vercelProductionUrl?.trim().replace(/\/$/, '');
  if (vercel) return /^https?:\/\//.test(vercel) ? vercel : `https://${vercel}`;
  return nodeEnv === 'development' ? 'http://localhost:3000' : APP_URL_FALLBACK;
}
