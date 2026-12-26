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
 * peer header (local development), `cf-connecting-ip` is ignored and the
 * XFF entry second from the end is used, because the first entry is
 * client-controlled and rotating it minted a fresh rate-limit bucket.
 */

// Published at https://www.cloudflare.com/ips/ (checked 2026-12-26).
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
    const [head, tail] = ip.split('::');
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
    for (const part of parts) {
      // An IPv4 tail such as ::ffff:203.0.113.7 counts as two groups.
      if (part.includes('.')) {
        if (isIP(part) !== 4) return null;
        for (const octet of part.split('.'))
          value = (value << BigInt(8)) | BigInt(octet);
      } else {
        value = (value << BigInt(16)) | BigInt(parseInt(part || '0', 16));
      }
    }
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
  if (peer && isIP(peer)) {
    if (!isCloudflareIp(peer)) return peer;
    const cf = headers.get('cf-connecting-ip')?.trim();
    if (cf && isIP(cf)) return cf;
    // Cloudflare peer without a usable cf header: fall through to XFF,
    // whose last entry is the edge nginx appended.
  }

  const chain = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const candidate = chain.length >= 2 ? chain[chain.length - 2] : chain[0];
  if (candidate && isIP(candidate)) return candidate;

  if (peer && isIP(peer)) return peer;
  return 'unknown';
}
