import { isIP } from 'node:net';

/**
 * The one client-IP function for every route.
 *
 * Production chain: Cloudflare, then nginx, then this app on loopback.
 * Cloudflare sets `cf-connecting-ip` to the real visitor and appends the
 * real visitor to any `x-forwarded-for` the client sent. nginx then appends
 * the Cloudflare edge address. So the first XFF entry is client-controlled
 * and must never key a rate limit: rotating it minted a fresh bucket.
 * Without `cf-connecting-ip`, the trustworthy XFF entry is second from the
 * end (real visitor, before the edge nginx appended). A single entry is
 * the peer nginx saw. `x-real-ip` is nginx `$remote_addr`, the edge.
 */
export function clientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip')?.trim();
  if (cf && isIP(cf)) return cf;

  const chain = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const candidate = chain.length >= 2 ? chain[chain.length - 2] : chain[0];
  if (candidate && isIP(candidate)) return candidate;

  const real = headers.get('x-real-ip')?.trim();
  if (real && isIP(real)) return real;
  return 'unknown';
}
