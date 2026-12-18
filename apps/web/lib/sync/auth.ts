import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { getDb } from './db';
import { account, session, user, verification } from './schema';
import {
  AUTH_SECRET_ENV,
  authBaseUrl,
  isSyncConfigured,
  trustedOrigins,
} from './config';
import { sendResetPasswordEmail } from './email';

/**
 * Better Auth instance, or `null` when sync is not configured.
 *
 * Returning `null` (instead of throwing) is what lets the whole app build and run with sync
 * switched off: callers use `getAuth()` and answer 503. `nextCookies()` must stay the last
 * plugin so it can attach Set-Cookie headers for server actions.
 */
/**
 * Headers Better Auth may read the client IP from, in order.
 *
 * Production chain: Cloudflare, then nginx, then this app on 127.0.0.1:3102. Cloudflare
 * sets `cf-connecting-ip` to the real visitor. nginx must pass it through (default) and
 * should also set `x-forwarded-for` / `x-real-ip`. Better Auth defaults to
 * `x-forwarded-for` only; without it every visitor fell into one shared rate-limit
 * bucket. Trusting these headers is safe only because the app port binds localhost
 * behind nginx, so visitors cannot reach it directly and forge them. If the app is
 * ever exposed directly, this list must go.
 */
export const IP_ADDRESS_HEADERS = [
  'cf-connecting-ip',
  'x-forwarded-for',
  'x-real-ip',
];

function buildAuth() {
  const db = getDb();
  if (!db) return null;

  return betterAuth({
    baseURL: authBaseUrl(),
    // Preview deployments serve from their own hostname, so the browser's origin would not match
    // `baseURL` and every sign-in would be rejected there.
    trustedOrigins: trustedOrigins(),
    secret: process.env[AUTH_SECRET_ENV],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      // No email verification yet, so accounts are usable immediately. Reset email below is
      // the first transactional mail; verification can follow on the same IRIS path.
      requireEmailVerification: false,
      minPasswordLength: 8,
      // Token lives 1 hour and is single-use (Better Auth consumes it on reset). All
      // sessions die with the old password, so a stolen session cannot survive a reset.
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Fire and forget, never awaited and never throws. Better Auth answers registered
        // and unregistered emails with the same body, but awaiting the IRIS round trip
        // only for registered emails would leak registration through response timing.
        void sendResetPasswordEmail({ email: user.email, url });
      },
    },
    rateLimit: {
      // Enabled by default in production. Reset endpoints get tighter limits than the
      // default: they send email and accept tokens, so they are the abuse surface.
      customRules: {
        '/request-password-reset': { window: 60, max: 3 },
        '/reset-password': { window: 60, max: 5 },
      },
    },
    session: {
      // Cookie cache: a short window where the session is trusted without a DB round trip.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: {
      database: { generateId: () => randomUUID() },
      ipAddress: { ipAddressHeaders: IP_ADDRESS_HEADERS },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = NonNullable<ReturnType<typeof buildAuth>>;

const globalForAuth = globalThis as unknown as { gencvAuth?: Auth | null };

/** Returns the auth instance, or `null` when sync is unconfigured. */
export function getAuth(): Auth | null {
  if (!isSyncConfigured()) return null;
  if (globalForAuth.gencvAuth === undefined)
    globalForAuth.gencvAuth = buildAuth();
  return globalForAuth.gencvAuth;
}
