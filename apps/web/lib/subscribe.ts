import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { subscribers } from './sync/schema';
import {
  JOBS_DIGEST_TEMPLATE_ID,
  SUBSCRIBE_CONFIRM_TEMPLATE_ID,
  sendIrisEmail,
} from './sync/email';

/**
 * Weekly new-jobs digest by email, double opt-in.
 *
 * A subscribe request always answers the same way, whether the address is new, pending,
 * confirmed, or invalid mail delivery is down. Only a confirmed address receives the
 * digest. Tokens are random, only their SHA-256 hashes are stored, and every digest
 * mints a fresh unsubscribe token, so an old digest link stops working once a newer
 * digest is sent.
 *
 * IRIS templates carry exactly one action URL. The confirm email points at the confirm
 * endpoint. The digest points at the unsubscribe landing page, which offers both
 * "lihat lowongan" and "berhenti berlangganan" and never unsubscribes on GET, because
 * mail scanners prefetch links.
 */

export type SubscriberStatus = 'pending' | 'confirmed' | 'unsubscribed';

export interface Subscriber {
  id: string;
  email: string;
  status: SubscriberStatus;
  confirmTokenHash: string | null;
  unsubscribeTokenHash: string | null;
  lastDigestWeek: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
}

export interface SubscriberStore {
  findByEmail(email: string): Promise<Subscriber | null>;
  findByConfirmTokenHash(hash: string): Promise<Subscriber | null>;
  findByUnsubscribeTokenHash(hash: string): Promise<Subscriber | null>;
  insert(subscriber: Subscriber): Promise<void>;
  update(id: string, patch: Partial<Subscriber>): Promise<void>;
  listConfirmed(limit: number): Promise<Subscriber[]>;
}

export type SendTemplate = (input: {
  templateId: string;
  email: string;
  url: string;
  idempotencyKey?: string;
  label: string;
}) => Promise<boolean>;

const defaultSend: SendTemplate = (input) => sendIrisEmail(input);

/** Pragmatic address check: one @, a dotted domain, no spaces, sane length. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokenMatches(token: string, hash: string | null): boolean {
  if (!hash) return false;
  const a = Buffer.from(hashToken(token));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** ISO week key in Asia/Jakarta, e.g. 2026-W51. Digest idempotency is per week. */
export function jakartaIsoWeek(now: Date): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const date = new Date(`${day}T00:00:00Z`);
  // ISO week: shift to the Thursday of the same week, week 1 holds the first Thursday.
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week =
    1 + Math.round((date.getTime() - firstThursday.getTime()) / 604_800_000);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export interface SubscribeDeps {
  store: SubscriberStore;
  /** Public origin, no trailing slash, e.g. https://ayokerja.meowlabs.id */
  origin: string;
  send?: SendTemplate;
  now?: Date;
}

/**
 * Creates or resets a pending subscription and sends the confirm email.
 * Returns nothing distinguishable: callers answer one generic response for every case,
 * including an already-confirmed address (no confirm email is resent then).
 */
export async function requestSubscribe(
  rawEmail: unknown,
  deps: SubscribeDeps,
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email) return;
  const now = deps.now ?? new Date();
  const send = deps.send ?? defaultSend;

  const existing = await deps.store.findByEmail(email);
  if (existing?.status === 'confirmed') return;

  const token = newToken();
  if (existing) {
    await deps.store.update(existing.id, {
      status: 'pending',
      confirmTokenHash: hashToken(token),
      confirmedAt: null,
    });
  } else {
    await deps.store.insert({
      id: randomUUID(),
      email,
      status: 'pending',
      confirmTokenHash: hashToken(token),
      unsubscribeTokenHash: null,
      lastDigestWeek: null,
      createdAt: now,
      confirmedAt: null,
    });
  }

  await send({
    templateId: SUBSCRIBE_CONFIRM_TEMPLATE_ID,
    email,
    url: `${deps.origin}/api/subscribe/confirm?token=${token}`,
    label: 'konfirmasi langganan',
  });
}

/** Confirms a pending subscription. True only when the token matched a pending row. */
export async function confirmSubscribe(
  token: unknown,
  deps: SubscribeDeps,
): Promise<boolean> {
  if (typeof token !== 'string' || !token) return false;
  const row = await deps.store.findByConfirmTokenHash(hashToken(token));
  if (!row || row.status !== 'pending') return false;
  if (!tokenMatches(token, row.confirmTokenHash)) return false;
  await deps.store.update(row.id, {
    status: 'confirmed',
    confirmTokenHash: null,
    confirmedAt: deps.now ?? new Date(),
  });
  return true;
}

/** Marks a subscriber unsubscribed. True when the token matched any row. */
export async function unsubscribe(
  token: unknown,
  deps: SubscribeDeps,
): Promise<boolean> {
  if (typeof token !== 'string' || !token) return false;
  const row = await deps.store.findByUnsubscribeTokenHash(hashToken(token));
  if (!row) return false;
  if (!tokenMatches(token, row.unsubscribeTokenHash)) return false;
  if (row.status !== 'unsubscribed') {
    await deps.store.update(row.id, { status: 'unsubscribed' });
  }
  return true;
}

export interface DigestResult {
  week: string;
  sent: number;
  skipped: number;
  failed: number;
}

/** Cap per digest run. Sequential sends keep IRIS and the relay unhurried. */
export const DIGEST_CAP = 500;

/**
 * Sends this week's digest to every confirmed subscriber who has not had it yet.
 * A rerun in the same ISO week skips everyone already sent. The week marker is only
 * written after IRIS accepts, and the IRIS idempotency key is deterministic per
 * subscriber per week, so a crash between send and marker still cannot double-deliver.
 */
export async function sendDigest(deps: SubscribeDeps): Promise<DigestResult> {
  const now = deps.now ?? new Date();
  const week = jakartaIsoWeek(now);
  const send = deps.send ?? defaultSend;
  const rows = await deps.store.listConfirmed(DIGEST_CAP);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const row of rows) {
    if (row.lastDigestWeek === week) {
      skipped += 1;
      continue;
    }
    const token = newToken();
    const ok = await send({
      templateId: JOBS_DIGEST_TEMPLATE_ID,
      email: row.email,
      url: `${deps.origin}/berhenti-berlangganan?token=${token}`,
      idempotencyKey: `digest-${week}-${row.id}`,
      label: 'digest lowongan',
    });
    if (!ok) {
      failed += 1;
      continue;
    }
    await deps.store.update(row.id, {
      unsubscribeTokenHash: hashToken(token),
      lastDigestWeek: week,
    });
    sent += 1;
  }
  return { week, sent, skipped, failed };
}

const CREATE_TABLE = sql`
  CREATE TABLE IF NOT EXISTS subscribers (
    id text PRIMARY KEY,
    email text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending'
      CHECK (status in ('pending', 'confirmed', 'unsubscribed')),
    confirm_token_hash text,
    unsubscribe_token_hash text,
    last_digest_week text,
    created_at timestamptz NOT NULL,
    confirmed_at timestamptz
  )
`;

const globalForSubscribers = globalThis as unknown as {
  gencvSubscribersTable?: Promise<void>;
};

/** Creates the subscribers table once per process. Migration 0004 does the same by hand. */
export function ensureSubscribersTable(db: Database): Promise<void> {
  if (!globalForSubscribers.gencvSubscribersTable) {
    globalForSubscribers.gencvSubscribersTable = db.execute(CREATE_TABLE).then(
      () => undefined,
      (error) => {
        globalForSubscribers.gencvSubscribersTable = undefined;
        throw error;
      },
    );
  }
  return globalForSubscribers.gencvSubscribersTable;
}

function toSubscriber(row: typeof subscribers.$inferSelect): Subscriber {
  return {
    ...row,
    status: row.status as SubscriberStatus,
  };
}

/** Drizzle-backed store. Ensures the table exists before every operation. */
export function drizzleSubscriberStore(db: Database): SubscriberStore {
  const ready = () => ensureSubscribersTable(db);
  return {
    async findByEmail(email) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.email, email))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async findByConfirmTokenHash(hash) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.confirmTokenHash, hash))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async findByUnsubscribeTokenHash(hash) {
      await ready();
      const [row] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.unsubscribeTokenHash, hash))
        .limit(1);
      return row ? toSubscriber(row) : null;
    },
    async insert(subscriber) {
      await ready();
      await db.insert(subscribers).values(subscriber);
    },
    async update(id, patch) {
      await ready();
      await db.update(subscribers).set(patch).where(eq(subscribers.id, id));
    },
    async listConfirmed(limit) {
      await ready();
      const rows = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.status, 'confirmed'))
        .limit(limit);
      return rows.map(toSubscriber);
    },
  };
}
