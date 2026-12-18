import { describe, expect, it, vi } from 'vitest';
import {
  dayMinus,
  isStatsAuthorized,
  jakartaDay,
  pathGroup,
  recordView,
} from './stats';
import { IP_ADDRESS_HEADERS } from './sync/auth';
import type { Database } from './sync/db';

describe('pathGroup', () => {
  it('maps known paths to their group', () => {
    expect(pathGroup('/')).toBe('/');
    expect(pathGroup('/lowongan')).toBe('/lowongan');
    expect(pathGroup('/lowongan/remote')).toBe('/lowongan');
    expect(pathGroup('/editor')).toBe('/editor');
    expect(pathGroup('/profil')).toBe('other');
  });

  it('strips query and hash so ids never reach storage', () => {
    expect(pathGroup('/editor?id=cv-rahasia')).toBe('/editor');
    expect(pathGroup('/lowongan#atas')).toBe('/lowongan');
  });

  it('rejects malformed paths', () => {
    expect(pathGroup('lowongan')).toBeNull();
    expect(pathGroup('//evil.example')).toBeNull();
    expect(pathGroup('/a b')).toBeNull();
    expect(pathGroup('/a\\b')).toBeNull();
    expect(pathGroup(42)).toBeNull();
    expect(pathGroup(undefined)).toBeNull();
    expect(pathGroup('/' + 'x'.repeat(200))).toBeNull();
  });

  it('does not let a lookalike prefix into a known group', () => {
    expect(pathGroup('/lowonganx')).toBe('other');
    expect(pathGroup('/editorial')).toBe('other');
  });
});

describe('jakartaDay', () => {
  it('uses the Asia/Jakarta calendar day', () => {
    // 2026-12-18 17:30 UTC is already 2026-12-19 00:30 in Jakarta.
    expect(jakartaDay(new Date('2026-12-18T17:30:00Z'))).toBe('2026-12-19');
    expect(jakartaDay(new Date('2026-12-18T10:00:00Z'))).toBe('2026-12-18');
  });

  it('dayMinus does calendar math across months', () => {
    expect(dayMinus('2026-12-18', 6)).toBe('2026-12-12');
    expect(dayMinus('2026-01-05', 29)).toBe('2025-12-07');
  });
});

describe('recordView', () => {
  it('increments the daily counter for the group', async () => {
    const onConflictDoUpdate = vi.fn(async () => undefined);
    const values = vi.fn(() => ({ onConflictDoUpdate }));
    const db = {
      execute: vi.fn(async () => undefined),
      insert: vi.fn(() => ({ values })),
    } as unknown as Database;

    const counted = await recordView(
      db,
      '/lowongan/remote',
      new Date('2026-12-18T10:00:00Z'),
    );

    expect(counted).toBe(true);
    expect(values).toHaveBeenCalledWith({
      day: '2026-12-18',
      pathGroup: '/lowongan',
      views: 1,
    });
    expect(onConflictDoUpdate).toHaveBeenCalledOnce();
  });

  it('rejects a malformed path without touching the database', async () => {
    const db = { execute: vi.fn(), insert: vi.fn() } as unknown as Database;
    expect(await recordView(db, '//evil.example')).toBe(false);
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('isStatsAuthorized', () => {
  const env = { STATS_TOKEN: 'token-rahasia' };

  it('accepts the right bearer token', () => {
    expect(isStatsAuthorized('Bearer token-rahasia', env)).toBe(true);
  });

  it('rejects wrong, missing, and malformed credentials', () => {
    expect(isStatsAuthorized('Bearer salah', env)).toBe(false);
    expect(isStatsAuthorized('Bearer token-rahasia-lebih', env)).toBe(false);
    expect(isStatsAuthorized('token-rahasia', env)).toBe(false);
    expect(isStatsAuthorized(null, env)).toBe(false);
  });

  it('rejects everything when the token env is unset', () => {
    expect(isStatsAuthorized('Bearer apa-pun', {})).toBe(false);
    expect(isStatsAuthorized('Bearer ', { STATS_TOKEN: '  ' })).toBe(false);
  });
});

describe('IP_ADDRESS_HEADERS', () => {
  it('reads Cloudflare first, then the nginx forwarded headers', () => {
    expect(IP_ADDRESS_HEADERS).toEqual([
      'cf-connecting-ip',
      'x-forwarded-for',
      'x-real-ip',
    ]);
  });
});
