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
/**
 * Normalize an origin from env: trim, drop every trailing slash, and give a
 * bare host its scheme (https, http for localhost). Env values arrive as
 * "ayokerja.meowlabs.id", "https://ayokerja.meowlabs.id//" and everything
 * between; canonicals and auth base URLs must come out identical for all of
 * them, or redirects and origin checks break on a formatting detail.
 */
export function normalizeOrigin(value: string | undefined): string {
  const trimmed = value?.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//.test(trimmed)) return trimmed;
  return /^localhost(:\d+)?$/.test(trimmed)
    ? `http://${trimmed}`
    : `https://${trimmed}`;
}

export function resolveAppUrl(
  explicit: string | undefined,
  vercelProductionUrl?: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  const normalized = normalizeOrigin(explicit);
  if (normalized) return normalized;
  const vercel = normalizeOrigin(vercelProductionUrl);
  if (vercel) return vercel;
  return nodeEnv === 'development' ? 'http://localhost:3000' : APP_URL_FALLBACK;
}
