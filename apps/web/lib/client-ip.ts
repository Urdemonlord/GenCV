import { isIP } from 'node:net';

/**
 * The one client-IP function for every route.
 *
 * Production chain: Cloudflare, then nginx, then this app on loopback.
 * nginx sets `x-real-ip` to `$remote_addr`, the peer it actually saw, and
 * appends that peer to `x-forwarded-for`. A client reaching the origin
 * directly can forge `cf-connecting-ip` and the early XFF entries, so
 * `cf-connecting-ip` is trusted only when the peer (`x-real-ip`) is in a
 * published Cloudflare range. A non-Cloudflare peer is the client itself:
 * its address keys the bucket and forged headers are ignored. Without a
 * valid peer header nothing in the chain is proven, so the fixed
 * `unknown` bucket is used rather than a forgeable XFF entry.
 */

// Published at https://www.cloudflare.com/ips/ (checked 2026-12-26).
// Refresh by copying both lists from that page and rerunning
// client-ip.test.ts. Stale ranges fail closed: a new edge is treated as a
// direct peer and keys its own bucket, never a forged visitor.
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

function ipToBigInt(ip: string): { value: bigint; bits: number } | null {
  const version = isIP(ip);
  if (version === 4) {
    let value = BigInt(0);
    for (const part of ip.split('.'))
      value = (value << BigInt(8)) | BigInt(part);
    return { value, bits: 32 };
  }
  if (version === 6) {
    // An IPv4 tail counts as two groups. Rewrite it as hex groups first
    // so the zero-compression count stays right for every spelling:
    // ::ffff:104.16.5.5 and 0:0:0:0:0:ffff:104.16.5.5 alike.
    let text = ip;
    if (text.includes('.')) {
      const cut = text.lastIndexOf(':');
      const v4 = text.slice(cut + 1);
      if (isIP(v4) !== 4) return null;
      const octets = v4.split('.').map(Number);
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      text = `${text.slice(0, cut + 1)}${hi}:${lo}`;
    }
    const [head, tail] = text.split('::');
    const headParts = head ? head.split(':') : [];
    const tailParts = tail ? tail.split(':') : [];
    const missing = 8 - headParts.length - tailParts.length;
    if (missing < 0) return null;
    const parts = [
      ...headParts,
      ...Array<string>(missing).fill('0'),
      ...tailParts,
    ];
    let value = BigInt(0);
    for (const part of parts)
      value = (value << BigInt(16)) | BigInt(parseInt(part || '0', 16));
    // IPv4-mapped ::ffff:a.b.c.d normalizes to the v4 address.
    if (value >> BigInt(32) === BigInt(0xffff))
      return { value: value & BigInt(0xffffffff), bits: 32 };
    return { value, bits: 128 };
  }
  return null;
}

/** True when the address sits in a published Cloudflare range. */
export function isCloudflareIp(ip: string): boolean {
  const parsed = ipToBigInt(ip.trim());
  if (!parsed) return false;
  for (const range of CLOUDFLARE_RANGES) {
    const [base, prefixText] = range.split('/');
    const baseParsed = ipToBigInt(base);
    if (!baseParsed || baseParsed.bits !== parsed.bits) continue;
    const shift = BigInt(parsed.bits - Number(prefixText));
    if (parsed.value >> shift === baseParsed.value >> shift) return true;
  }
  return false;
}

export function clientIp(headers: Headers): string {
  const peer = headers.get('x-real-ip')?.trim();
  // No valid peer from nginx means nothing in the chain is proven.
  // A fixed bucket cannot be rotated by forging headers.
  if (!peer || !isIP(peer)) return 'unknown';
  if (!isCloudflareIp(peer)) return peer;

  const cf = headers.get('cf-connecting-ip')?.trim();
  if (cf && isIP(cf)) return cf;

  // Cloudflare peer without a usable cf header: XFF second from the end
  // is the visitor Cloudflare appended, before nginx appended the edge.
  const chain = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const candidate = chain.length >= 2 ? chain[chain.length - 2] : undefined;
  if (candidate && isIP(candidate)) return candidate;
  return peer;
}
