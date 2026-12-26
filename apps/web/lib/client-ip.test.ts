import { describe, expect, it } from 'vitest';
import { clientIp, isCloudflareIp } from './client-ip';

const h = (init: Record<string, string>) => new Headers(init);
// 104.16.0.0/13 is a published Cloudflare range; nginx reports the edge
// it saw as x-real-ip.
const EDGE = '104.16.5.5';

describe('isCloudflareIp', () => {
  it('matches published v4 and v6 ranges and rejects others', () => {
    expect(isCloudflareIp('104.16.5.5')).toBe(true);
    expect(isCloudflareIp('104.23.255.255')).toBe(true);
    expect(isCloudflareIp('104.24.0.1')).toBe(true);
    expect(isCloudflareIp('172.64.1.1')).toBe(true);
    expect(isCloudflareIp('2606:4700::6810:85e5')).toBe(true);
    expect(isCloudflareIp('2a06:98c0::1')).toBe(true);
    expect(isCloudflareIp('203.0.113.7')).toBe(false);
    expect(isCloudflareIp('104.32.0.1')).toBe(false);
    expect(isCloudflareIp('2001:db8::1')).toBe(false);
    expect(isCloudflareIp('bukan-ip')).toBe(false);
    // IPv4-mapped spellings normalize to the v4 address.
    expect(isCloudflareIp('::ffff:104.16.5.5')).toBe(true);
    expect(isCloudflareIp('0:0:0:0:0:ffff:104.16.5.5')).toBe(true);
    expect(isCloudflareIp('::ffff:6810:0505')).toBe(true);
    expect(isCloudflareIp('::ffff:203.0.113.7')).toBe(false);
    expect(isCloudflareIp('0:0:0:0:0:ffff:cb00:7107')).toBe(false);
  });
});

describe('clientIp', () => {
  it('trusts cf-connecting-ip only behind a Cloudflare peer', () => {
    expect(
      clientIp(
        h({
          'x-real-ip': EDGE,
          'cf-connecting-ip': '203.0.113.7',
          'x-forwarded-for': '198.51.100.99, 203.0.113.7, 104.16.5.5',
        }),
      ),
    ).toBe('203.0.113.7');
    expect(
      clientIp(
        h({
          'x-real-ip': '2606:4700::6810:85e5',
          'cf-connecting-ip': '2001:db8::7',
        }),
      ),
    ).toBe('2001:db8::7');
  });

  it('ignores a forged cf-connecting-ip from a direct peer', () => {
    // Attacker reaches the origin directly and forges both headers.
    // nginx reports the attacker as x-real-ip, so that keys the bucket
    // and rotating the forged values mints nothing.
    const a = clientIp(
      h({
        'x-real-ip': '198.51.100.23',
        'cf-connecting-ip': '203.0.113.7',
        'x-forwarded-for': '203.0.113.7, 198.51.100.23',
      }),
    );
    const b = clientIp(
      h({
        'x-real-ip': '198.51.100.23',
        'cf-connecting-ip': '192.0.2.55',
        'x-forwarded-for': '192.0.2.55, 198.51.100.23',
      }),
    );
    expect(a).toBe('198.51.100.23');
    expect(b).toBe(a);
  });

  it('ignores cf-connecting-ip without a peer header', () => {
    expect(clientIp(h({ 'cf-connecting-ip': '203.0.113.7' }))).toBe('unknown');
  });

  it('falls back to the XFF visitor behind a Cloudflare peer', () => {
    expect(
      clientIp(
        h({
          'x-real-ip': EDGE,
          'x-forwarded-for': '198.51.100.99, 203.0.113.7, 104.16.5.5',
        }),
      ),
    ).toBe('203.0.113.7');
  });

  it('trusts nothing without a valid peer', () => {
    expect(
      clientIp(
        h({
          'cf-connecting-ip': '203.0.113.7',
          'x-forwarded-for': '198.51.100.99, 203.0.113.7, 104.16.5.5',
        }),
      ),
    ).toBe('unknown');
    expect(
      clientIp(
        h({
          'x-real-ip': 'bukan-ip',
          'x-forwarded-for': '203.0.113.7, 104.16.5.5',
        }),
      ),
    ).toBe('unknown');
  });

  it('recognizes an IPv4-mapped Cloudflare peer', () => {
    expect(
      clientIp(
        h({
          'x-real-ip': '::ffff:104.16.5.5',
          'cf-connecting-ip': '203.0.113.7',
        }),
      ),
    ).toBe('203.0.113.7');
  });

  it('rejects garbage and falls back to unknown', () => {
    expect(clientIp(h({ 'x-forwarded-for': 'bukan-ip, juga-bukan' }))).toBe(
      'unknown',
    );
    expect(clientIp(h({}))).toBe('unknown');
  });
});
