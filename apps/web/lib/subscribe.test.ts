import { describe, expect, it, vi } from 'vitest';
import {
  clientIp,
  confirmSubscribe,
  hashToken,
  isDigestAuthorized,
  jakartaDate,
  jakartaIsoWeek,
  jobMatchesCity,
  normalizeCity,
  normalizeFrequency,
  digestBodyText,
  jobMatchesKeywords,
  normalizeKeywords,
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
    async listConfirmed(limit, period, frequency) {
      return rows
        .filter(
          (r) =>
            r.status === 'confirmed' &&
            r.frequency === frequency &&
            r.lastDigestWeek !== period,
        )
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        )
        .slice(0, limit);
    },
    async claimDigest(id, period, unsubscribeTokenHash, frequency) {
      const row = rows.find((r) => r.id === id);
      if (
        !row ||
        row.status !== 'confirmed' ||
        row.frequency !== frequency ||
        row.lastDigestWeek === period
      ) {
        return false;
      }
      row.unsubscribeTokenHash = unsubscribeTokenHash;
      row.lastDigestWeek = period;
      return true;
    },
    async countDigestSent(period, frequency) {
      return rows.filter(
        (r) =>
          r.status === 'confirmed' &&
          r.frequency === frequency &&
          r.lastDigestWeek === period,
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
    confirmTokenExpiresAt: null,
    unsubscribeTokenHash: null,
    lastDigestWeek: null,
    keywords: null,
    pendingKeywords: null,
    frequency: 'weekly',
    pendingFrequency: null,
    city: null,
    pendingCity: null,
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
      digestJobs: [],
    });
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';
    expect(send.mock.calls[0][0].url).toContain('/kabar?token=');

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

    const first = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(first).toEqual({
      frequency: 'weekly',
      period: '2026-W51',
      week: '2026-W51',
      sent: 2,
      skipped: 0,
      failed: 0,
    });
    expect(send.mock.calls[0][0].templateId).toBe('jobs.digest');
    expect(send.mock.calls[0][0].idempotencyKey).toBe('digest-2026-W51-sub-1');
    expect(send.mock.calls[0][0].url).toContain('/kabar?token=');

    const second = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(second).toEqual({
      frequency: 'weekly',
      period: '2026-W51',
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
    const result = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(result).toEqual({
      frequency: 'weekly',
      period: '2026-W51',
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
    const result = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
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
    const first = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(first.sent).toBe(500);
    const second = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(second).toEqual({
      frequency: 'weekly',
      period: '2026-W51',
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
    const result = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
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
    expect(
      clientIp(
        h({ 'x-real-ip': '104.16.5.5', 'cf-connecting-ip': '203.0.113.7' }),
      ),
    ).toBe('203.0.113.7');
    expect(
      clientIp(
        h({
          'x-real-ip': '104.16.5.5',
          'cf-connecting-ip': 'bukan-ip',
          'x-forwarded-for': '198.51.100.2, 104.16.5.5',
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

describe('follow-up findings', () => {
  it('logs confirm send failure without address or token', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => false);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    expect(error).toHaveBeenCalledTimes(1);
    const logged = String(error.mock.calls[0][0]);
    expect(logged).toContain('konfirmasi langganan');
    expect(logged).not.toContain('user@contoh.com');
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';
    expect(logged).not.toContain(token);
    error.mockRestore();
  });

  it('confirm token expires after 48 hours, resubscribe mints fresh', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    const t0 = new Date('2026-12-18T13:00:00Z');
    await requestSubscribe('user@contoh.com', {
      store,
      origin: ORIGIN,
      send,
      now: t0,
    });
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';
    const after48h = new Date(t0.getTime() + 48 * 60 * 60_000 + 1000);
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN, now: after48h }),
    ).resolves.toBe(false);
    expect(store.rows[0].status).toBe('pending');
    await requestSubscribe('user@contoh.com', {
      store,
      origin: ORIGIN,
      send,
      now: after48h,
    });
    expect(send).toHaveBeenCalledTimes(2);
    const fresh =
      new URL(send.mock.calls[1][0].url).searchParams.get('token') ?? '';
    expect(fresh).not.toBe(token);
    await expect(
      confirmSubscribe(fresh, { store, origin: ORIGIN, now: after48h }),
    ).resolves.toBe(true);
  });

  it('pending row without expiry cannot confirm', async () => {
    const store = fakeStore([
      confirmedRow({
        status: 'pending',
        confirmTokenHash: hashToken('token-lama'),
        confirmTokenExpiresAt: null,
      }),
    ]);
    await expect(
      confirmSubscribe('token-lama', { store, origin: ORIGIN }),
    ).resolves.toBe(false);
  });

  it('digest skips rows a concurrent run already claimed', async () => {
    const store = fakeStore([confirmedRow()]);
    store.claimDigest = async () => false;
    const send = vi.fn<SendTemplate>(async () => true);
    const result = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now: new Date('2026-12-18T13:00:00Z'),
      digestJobs: [],
    });
    expect(result.sent).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('two concurrent digest runs send once total', async () => {
    const store = fakeStore([confirmedRow()]);
    const send = vi.fn<SendTemplate>(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return true;
    });
    const now = new Date('2026-12-18T13:00:00Z');
    const [a, b] = await Promise.all([
      sendDigest({ store, origin: ORIGIN, send, now, digestJobs: [] }),
      sendDigest({ store, origin: ORIGIN, send, now, digestJobs: [] }),
    ]);
    expect(a.sent + b.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('kata kunci alert', () => {
  it('normalisasi maks 5, huruf kecil, tanpa duplikat', () => {
    expect(normalizeKeywords('Golang, data, GOLANG, a, marketing')).toBe(
      'golang,data,marketing',
    );
    expect(normalizeKeywords('')).toBeNull();
    expect(normalizeKeywords(42)).toBeNull();
  });
  it('cocok di judul, perusahaan, atau isi', () => {
    const job = {
      title: 'Backend Engineer',
      company: 'Acme',
      description: 'Go dan Postgres',
    };
    expect(jobMatchesKeywords(job, 'golang,postgres')).toBe(true);
    expect(jobMatchesKeywords(job, 'marketing')).toBe(false);
    expect(jobMatchesKeywords(job, null)).toBe(true);
  });
  it('digest membawa kata kunci di tautan kabar', async () => {
    const store = fakeStore([confirmedRow({ keywords: 'golang,data' })]);
    const send = vi.fn<SendTemplate>(async () => true);
    await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now: new Date('2026-12-21T02:46:00Z'),
      digestJobs: [],
    });
    expect(send.mock.calls[0][0].url).toContain('&kata=golang%2Cdata');
  });
  it('kata kunci baru butuh konfirmasi email dulu', async () => {
    const store = fakeStore([confirmedRow()]);
    let confirmUrl = '';
    const send = vi.fn<SendTemplate>(async (input) => {
      confirmUrl = input.url;
      return true;
    });
    await requestSubscribe(
      store.rows[0].email,
      { store, origin: ORIGIN, send },
      'golang',
    );
    expect(store.rows[0].keywords).toBeNull();
    expect(store.rows[0].pendingKeywords).toBe('golang');
    expect(send).toHaveBeenCalledTimes(1);
    const token = new URL(confirmUrl).searchParams.get('token');
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(true);
    expect(store.rows[0].keywords).toBe('golang');
    expect(store.rows[0].pendingKeywords).toBeNull();
  });
  it('feed mati: digest gagal tanpa menandai minggu', async () => {
    const store = fakeStore([confirmedRow()]);
    const send = vi.fn<SendTemplate>(async () => true);
    const result = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now: new Date('2026-12-21T02:46:00Z'),
    });
    expect(result.sent).toBe(0);
    expect(result.failed).toBe(1);
    expect(send).not.toHaveBeenCalled();
    expect(store.rows[0].lastDigestWeek).toBeNull();
  });
});

describe('nit digest dan kata kunci', () => {
  it('baris pertama kepanjangan dipotong, tidak kosong', () => {
    const body = digestBodyText(
      [
        {
          title: 'x'.repeat(9000),
          company: 'Acme',
          description: '',
          url: 'https://ayokerja.meowlabs.id/kabar',
        },
      ],
      null,
    );
    expect(body.length).toBeGreaterThan(0);
    expect(body.length).toBeLessThanOrEqual(5500);
  });
  it('hapus kata kunci lewat konfirmasi', async () => {
    const store = fakeStore([confirmedRow({ keywords: 'golang' })]);
    let confirmUrl = '';
    const send = vi.fn<SendTemplate>(async (input) => {
      confirmUrl = input.url;
      return true;
    });
    await requestSubscribe(
      store.rows[0].email,
      { store, origin: ORIGIN, send },
      '',
    );
    expect(store.rows[0].keywords).toBe('golang');
    const token = new URL(confirmUrl).searchParams.get('token');
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(true);
    expect(store.rows[0].keywords).toBeNull();
  });
});

describe('frekuensi harian dan mingguan', () => {
  const now = new Date('2026-12-23T02:00:00Z'); // Rabu 09.00 WIB

  it('normalizeFrequency dan jakartaDate', () => {
    expect(normalizeFrequency('daily')).toBe('daily');
    expect(normalizeFrequency('harian')).toBe('daily');
    expect(normalizeFrequency('weekly')).toBe('weekly');
    expect(normalizeFrequency('mingguan')).toBe('weekly');
    expect(normalizeFrequency('bulanan')).toBeNull();
    expect(normalizeFrequency(undefined)).toBeNull();
    expect(jakartaDate(now)).toBe('2026-12-23');
    // 23.30 WIB masih tanggal yang sama, 00.30 WIB besoknya.
    expect(jakartaDate(new Date('2026-12-23T16:30:00Z'))).toBe('2026-12-23');
    expect(jakartaDate(new Date('2026-12-23T17:30:00Z'))).toBe('2026-12-24');
  });

  it('harian idempoten per tanggal, besok kirim lagi', async () => {
    const store = fakeStore([confirmedRow({ frequency: 'daily' })]);
    const send = vi.fn<SendTemplate>(async () => true);
    const first = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
      frequency: 'daily',
    });
    expect(first).toEqual({
      frequency: 'daily',
      period: '2026-12-23',
      week: '2026-12-23',
      sent: 1,
      skipped: 0,
      failed: 0,
    });
    expect(send.mock.calls[0][0].idempotencyKey).toBe(
      'digest-2026-12-23-sub-1',
    );
    const rerun = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
      frequency: 'daily',
    });
    expect(rerun.sent).toBe(0);
    expect(rerun.skipped).toBe(1);
    const tomorrow = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now: new Date(now.getTime() + 24 * 60 * 60_000),
      digestJobs: [],
      frequency: 'daily',
    });
    expect(tomorrow.sent).toBe(1);
    expect(tomorrow.period).toBe('2026-12-24');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('run harian tidak menyentuh pelanggan mingguan, dan sebaliknya', async () => {
    const store = fakeStore([
      confirmedRow({ id: 'harian', email: 'h@contoh.com', frequency: 'daily' }),
      confirmedRow({ id: 'mingguan', email: 'm@contoh.com' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);
    const daily = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
      frequency: 'daily',
    });
    expect(daily.sent).toBe(1);
    expect(send.mock.calls[0][0].email).toBe('h@contoh.com');
    const weekly = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(weekly.sent).toBe(1);
    expect(send.mock.calls[1][0].email).toBe('m@contoh.com');
    // Rerun dua-duanya di periode sama: tidak ada kiriman dobel.
    const dailyAgain = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
      frequency: 'daily',
    });
    const weeklyAgain = await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      digestJobs: [],
    });
    expect(dailyAgain.sent + weeklyAgain.sent).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('default mingguan untuk pelanggan lama tanpa pilihan', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    expect(store.rows[0].frequency).toBe('weekly');
    expect(store.rows[0].city).toBeNull();
  });

  it('pilihan harian dan kota tersimpan saat daftar, berlaku setelah konfirmasi', async () => {
    const store = fakeStore();
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe(
      'user@contoh.com',
      { store, origin: ORIGIN, send },
      'golang',
      {
        frequency: 'daily',
        city: ' Jakarta ',
      },
    );
    expect(store.rows[0].status).toBe('pending');
    expect(store.rows[0].frequency).toBe('daily');
    expect(store.rows[0].city).toBe('jakarta');
    const token =
      new URL(send.mock.calls[0][0].url).searchParams.get('token') ?? '';
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(true);
    expect(store.rows[0].status).toBe('confirmed');
    expect(store.rows[0].frequency).toBe('daily');
  });

  it('ganti frekuensi pelanggan terkonfirmasi butuh konfirmasi email', async () => {
    const store = fakeStore([confirmedRow()]);
    let confirmUrl = '';
    const send = vi.fn<SendTemplate>(async (input) => {
      confirmUrl = input.url;
      return true;
    });
    await requestSubscribe(
      store.rows[0].email,
      { store, origin: ORIGIN, send },
      '',
      { frequency: 'daily', city: 'Bandung' },
    );
    // Belum klik: frekuensi lama tetap berlaku.
    expect(store.rows[0].frequency).toBe('weekly');
    expect(store.rows[0].pendingFrequency).toBe('daily');
    expect(store.rows[0].pendingCity).toBe('bandung');
    expect(send).toHaveBeenCalledTimes(1);
    const token = new URL(confirmUrl).searchParams.get('token');
    await expect(
      confirmSubscribe(token, { store, origin: ORIGIN }),
    ).resolves.toBe(true);
    expect(store.rows[0].frequency).toBe('daily');
    expect(store.rows[0].city).toBe('bandung');
    expect(store.rows[0].pendingFrequency).toBeNull();
  });

  it('email saja ke pelanggan harian tidak mengubah preferensinya', async () => {
    const store = fakeStore([
      confirmedRow({ frequency: 'daily', city: 'jakarta', keywords: 'golang' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);
    await requestSubscribe('user@contoh.com', { store, origin: ORIGIN, send });
    expect(send).not.toHaveBeenCalled();
    expect(store.rows[0].frequency).toBe('daily');
    expect(store.rows[0].city).toBe('jakarta');
  });

  it('kota menyaring badan email dan tautan kabar', async () => {
    expect(normalizeCity(' Jakarta Selatan ')).toBe('jakarta selatan');
    expect(normalizeCity('x')).toBeNull();
    expect(normalizeCity('jakarta123')).toBeNull();
    expect(jobMatchesCity('Jakarta, Indonesia', 'jakarta')).toBe(true);
    expect(jobMatchesCity('Bandung, Indonesia', 'jakarta')).toBe(false);
    expect(jobMatchesCity('Remote', null)).toBe(true);
    const store = fakeStore([
      confirmedRow({ frequency: 'daily', city: 'jakarta' }),
    ]);
    const send = vi.fn<SendTemplate>(async () => true);
    await sendDigest({
      store,
      origin: ORIGIN,
      send,
      now,
      frequency: 'daily',
      digestJobs: [
        {
          title: 'Backend',
          company: 'Acme',
          description: '',
          location: 'Jakarta, Indonesia',
          url: 'https://ayokerja.meowlabs.id/lowongan/a',
        },
        {
          title: 'Frontend',
          company: 'Beta',
          description: '',
          location: 'Bandung, Indonesia',
          url: 'https://ayokerja.meowlabs.id/lowongan/b',
        },
      ],
    });
    expect(send.mock.calls[0][0].bodyText).toContain('Backend');
    expect(send.mock.calls[0][0].bodyText).not.toContain('Frontend');
    expect(send.mock.calls[0][0].url).toContain('kota=jakarta');
  });
});
