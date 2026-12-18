import { describe, expect, it, vi } from 'vitest';
import {
  clientIp,
  confirmSubscribe,
  hashToken,
  isDigestAuthorized,
  jakartaIsoWeek,
  normalizeEmail,
  requestSubscribe,
  sendDigest,
  unsubscribe,
  type SendTemplate,
  type Subscriber,
  type SubscriberStore,
} from './subscribe';

const ORIGIN = 'https://ayokerja.meowlabs.id';

function fakeStore(seed: Subscriber[] = []): SubscriberStore & {
  rows: Subscriber[];
} {
  const rows = [...seed];
  return {
    rows,
    async findByEmail(email) {
      return rows.find((r) => r.email === email) ?? null;
    },
    async findByConfirmTokenHash(hash) {
      return rows.find((r) => r.confirmTokenHash === hash) ?? null;
    },
    async findByUnsubscribeTokenHash(hash) {
      return rows.find((r) => r.unsubscribeTokenHash === hash) ?? null;
    },
    async insert(subscriber) {
      rows.push(subscriber);
    },
    async update(id, patch) {
      const row = rows.find((r) => r.id === id);
      if (row) Object.assign(row, patch);
    },
    async listConfirmed(limit, week) {
      return rows
        .filter((r) => r.status === 'confirmed' && r.lastDigestWeek !== week)
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        )
        .slice(0, limit);
    },
    async countDigestSent(week) {
      return rows.filter(
        (r) => r.status === 'confirmed' && r.lastDigestWeek === week,
      ).length;
    },
  };
}

function confirmedRow(patch: Partial<Subscriber> = {}): Subscriber {
  return {
    id: 'sub-1',
    email: 'user@contoh.com',
    status: 'confirmed',
    confirmTokenHash: null,
    unsubscribeTokenHash: null,
    lastDigestWeek: null,
    lastConfirmSentAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    confirmedAt: new Date('2026-12-01T00:00:00Z'),
    ...patch,
  };
}

describe('normalizeEmail', () => {
  it('lowercases and trims a valid address', () => {
    expect(normalizeEmail('  User@Contoh.COM ')).toBe('user@contoh.com');
  });

  it('rejects malformed input', () => {
    for (const bad of [
      '',
      'bukan-email',
      'a@b',
      'a b@c.com',
      'a@.com',
      42,
      null,
    ]) {
      expect(normalizeEmail(bad)).toBeNull();
    }
  });
});

describe('jakartaIsoWeek', () => {
  it('keys by ISO week in Jakarta time', () => {
    // Friday 18 Dec 2026 20:00 WIB is ISO week 51.
    expect(jakartaIsoWeek(new Date('2026-12-18T13:00:00Z'))).toBe('2026-W51');
    // Sunday 20 Dec 2026 23:30 WIB is still week 51; Monday 00:30 WIB is week 52.
    expect(jakartaIsoWeek(new Date('2026-12-20T16:30:00Z'))).toBe('2026-W51');
    expect(jakartaIsoWeek(new Date('2026-12-20T17:30:00Z'))).toBe('2026-W52');
  });
});

describe('requestSubscribe', () => {
  it('creates a pending row, stores only the token hash, sends the confirm email', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('User@Contoh.com', { store, origin: ORIGIN, send });

    expect(store.rows).toHaveLength(1);
    expect(store.rows[0].status).toBe('pending');
    expect(send).toHaveBeenCalledTimes(1);
    const call = send.mock.calls[0][0];
    expect(call.templateId).toBe('auth.subscribe');
    expect(call.email).toBe('user@contoh.com');
    const token = new URL(call.url).searchParams.get('token') ?? '';
    expect(token).toBeTruthy();
    expect(store.rows[0].confirmTokenHash).toBe(hashToken(token));
    expect(store.rows[0].confirmTokenHash).not.toBe(token);
  });

  it('does not resend a confirm email to a confirmed address', async () => {
    const store = fakeStore([confirmedRow()]);
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    expect(send).not.toHaveBeenCalled();
    expect(store.rows[0].status).toBe('confirmed');
  });

  it('resets an unsubscribed address to pending with a fresh token', async () => {
    const store = fakeStore([
      confirmedRow({ status: 'unsubscribed', unsubscribeTokenHash: 'x' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    expect(store.rows[0].status).toBe('pending');
    expect(send).toHaveBeenCalledTimes(1);
    // Old unsubscribe link is revoked on resubscribe.
    expect(store.rows[0].unsubscribeTokenHash).toBeNull();
  });

  it('holds a per-email cooldown on confirm resends, old link stays valid', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    const t0 = new Date('2026-12-18T13:00:00Z');
    await requestSubscribe('user@contoh.com', {
      store,
      origin: ORIGIN,
      send,
      now: t0,
    });
    const firstHash = store.rows[0].confirmTokenHash;
    await requestSubscribe('user@contoh.com', {
      store,
      origin: ORIGIN,
      send,
      now: new Date(t0.getTime() + 60_000),
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.rows[0].confirmTokenHash).toBe(firstHash);
    await requestSubscribe('user@contoh.com', {
      store,
      origin: ORIGIN,
      send,
      now: new Date(t0.getTime() + 11 * 60_000),
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(store.rows[0].confirmTokenHash).not.toBe(firstHash);
  });

  it('ignores malformed email without touching the store', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('bukan-email', { store, origin: ORIGIN, send });
    expect(store.rows).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('confirm and unsubscribe flow', () => {
  it('confirms with the emailed token, then the token is spent', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';

    await expect(
      confirmSubscribe('token-salah', { store, origin: ORIGIN }),
    ).resolves.toBe(false);
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(true);
    expect(store.rows[0].status).toBe('confirmed');
    expect(store.rows[0].confirmedAt).toBeTruthy();
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(false);
  });

  it('unsubscribes with the digest token', async () => {
    const store = fakeStore([confirmedRow()]);
    const send = vi.fn<SendTemplate>(async () => true);
    await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now: new Date('2026-12-18T13:00:00Z'),
    });
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';
    expect(send.mock.calls[0][0].url).toContain('/berhenti-berlangganan');

    await expect(
      unsubscribe('token-salah', { store, origin: ORIGIN }),
    ).resolves.toBe(false);
    await expect(unsubscribe(token, { store, origin: ORIGIN })).resolves.toBe(
      true,
    );
    expect(store.rows[0].status).toBe('unsubscribed');
  });
});

describe('sendDigest', () => {
  const now = new Date('2026-12-18T13:00:00Z');

  it('sends once per week, skips on rerun, deterministic idempotency key', async () => {
    const store = fakeStore([
      confirmedRow(),
      confirmedRow({ id: 'sub-2', email: 'lain@contoh.com' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);

    const first = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(first).toEqual({ week: '2026-W51', sent: 2, skipped: 0, failed: 0 });
    expect(send.mock.calls[0][0].templateId).toBe('jobs.digest');
    expect(send.mock.calls[0][0].idempotencyKey).toBe('digest-2026-W51-sub-1');

    const second = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(second).toEqual({
      week: '2026-W51',
      sent: 0,
      skipped: 2,
      failed: 0,
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('counts IRIS refusals as failed and leaves the week unmarked for retry', async () => {
    const store = fakeStore([confirmedRow()]);
    const send = vi.fn<SendTemplate>(async () => false);
    const result = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(result).toEqual({
      week: '2026-W51',
      sent: 0,
      skipped: 0,
      failed: 1,
    });
    expect(store.rows[0].lastDigestWeek).toBeNull();
  });

  it('persists token hash and week before sending, rolls week back on refusal', async () => {
    const store = fakeStore([confirmedRow()]);
    const seenDuringSend: { hash: string | null; week: string | null } = {
      hash: null,
      week: null,
    };
    const send = vi.fn<SendTemplate>(async (input) => {
      seenDuringSend.hash = store.rows[0].unsubscribeTokenHash;
      seenDuringSend.week = store.rows[0].lastDigestWeek;
      const token = new URL(input.url).searchParams.get('token') ?? '';
      expect(seenDuringSend.hash).toBe(hashToken(token));
      return false;
    });
    const result = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(seenDuringSend.week).toBe('2026-W51');
    expect(result.failed).toBe(1);
    expect(store.rows[0].lastDigestWeek).toBeNull();
  });

  it('rerun reaches subscribers past the cap instead of starving them', async () => {
    const seed = Array.from({ length: 505 }, (_, i) =>
      confirmedRow({
        id: `sub-${String(i).padStart(3, '0')}`,
        email: `user${i}@contoh.com`,
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)),
      }),
    );
    const store = fakeStore(seed);
    const send = vi.fn<SendTemplate>(async () => true);
    const first = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(first.sent).toBe(500);
    const second = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(second).toEqual({
      week: '2026-W51',
      sent: 5,
      skipped: 500,
      failed: 0,
    });
    expect(send).toHaveBeenCalledTimes(505);
  });

  it('never sends to pending or unsubscribed rows', async () => {
    const store = fakeStore([
      confirmedRow({ status: 'pending' }),
      confirmedRow({ id: 'sub-2', status: 'unsubscribed' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);
    const result = await sendDigest({ store, origin: ORIGIN, send, now });
    expect(result.sent).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('digest gate', () => {
  it('uses its own DIGEST_TOKEN, not STATS_TOKEN', () => {
    const env = { DIGEST_TOKEN: 'rahasia', STATS_TOKEN: 'statistik' } as Record<
      string,
      string | undefined
    >;
    expect(isDigestAuthorized('Bearer rahasia', env)).toBe(true);
    expect(isDigestAuthorized('Bearer statistik', env)).toBe(false);
    expect(isDigestAuthorized('Bearer salah', env)).toBe(false);
    expect(isDigestAuthorized(null, env)).toBe(false);
    expect(isDigestAuthorized('Bearer rahasia', {})).toBe(false);
  });
});

describe('clientIp', () => {
  it('accepts only syntactically valid IPs from the header chain', () => {
    const h = (init: Record<string, string>) => new Headers(init);
    expect(clientIp(h({ 'cf-connecting-ip': '203.0.113.7' }))).toBe(
      '203.0.113.7',
    );
    expect(
      clientIp(
        h({
          'cf-connecting-ip': 'bukan-ip',
          'x-forwarded-for': '198.51.100.2, 10.0.0.1',
        }),
      ),
    ).toBe('198.51.100.2');
    expect(clientIp(h({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
    expect(clientIp(h({ 'cf-connecting-ip': 'x'.repeat(500) }))).toBe(
      'unknown',
    );
    expect(clientIp(h({}))).toBe('unknown');
  });
});
