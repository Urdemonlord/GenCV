import { describe, expect, it } from 'vitest';
import { clientIp } from './client-ip';

const h = (init: Record<string, string>) => new Headers(init);

describe('clientIp', () => {
  it('prefers cf-connecting-ip over a forged x-forwarded-for', () => {
    expect(
      clientIp(
        h({
          'cf-connecting-ip': '203.0.113.7',
          'x-forwarded-for': '198.51.100.99, 203.0.113.7, 172.16.0.1',
        }),
      ),
    ).toBe('203.0.113.7');
  });

  it('ignores the forged first x-forwarded-for entry', () => {
    // Client sends 198.51.100.99, Cloudflare appends the real visitor,
    // nginx appends the Cloudflare edge. Rotating the forged entry must
    // not mint a new rate-limit bucket.
    const a = clientIp(
      h({ 'x-forwarded-for': '198.51.100.99, 203.0.113.7, 172.16.0.1' }),
    );
    const b = clientIp(
      h({ 'x-forwarded-for': '192.0.2.55, 203.0.113.7, 172.16.0.1' }),
    );
    expect(a).toBe('203.0.113.7');
    expect(b).toBe(a);
  });

  it('reads the real visitor from a clean chain', () => {
    expect(clientIp(h({ 'x-forwarded-for': '203.0.113.7, 172.16.0.1' }))).toBe(
      '203.0.113.7',
    );
  });

  it('rejects garbage and falls back to unknown', () => {
    expect(clientIp(h({ 'x-forwarded-for': 'bukan-ip, juga-bukan' }))).toBe(
      'unknown',
    );
    expect(clientIp(h({}))).toBe('unknown');
  });
});
