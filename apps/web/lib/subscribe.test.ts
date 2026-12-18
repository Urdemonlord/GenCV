import { describe, expect, it, vi } from 'vitest';
import {
  confirmSubscribe,
  hashToken,
  jakartaIsoWeek,
  normalizeEmail,
  requestSubscribe,
  sendDigest,
  unsubscribe,
  type SendTemplate,
  type Subscriber,
  type SubscriberStore,
} from './subscribe';
import { isStatsAuthorized } from './stats';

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
    async listConfirmed(limit) {
      return rows.filter((r) => r.status === 'confirmed').slice(0, limit);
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
  it('uses the same STATS_TOKEN bearer gate as /api/stats', () => {
    const env = { STATS_TOKEN: 'rahasia' } as Record<
      string,
      string | undefined
    >;
    expect(isStatsAuthorized('Bearer rahasia', env)).toBe(true);
    expect(isStatsAuthorized('Bearer salah', env)).toBe(false);
    expect(isStatsAuthorized(null, env)).toBe(false);
    expect(isStatsAuthorized('Bearer rahasia', {})).toBe(false);
  });
});
