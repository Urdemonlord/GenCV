import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

/**
 * Drizzle schema for cloud sync: Better Auth's own tables (user/session/account/verification)
 * plus the CV documents. Column names are snake_case, matching Better Auth's defaults, so
 * the adapter needs no field mapping.
 *
 * The `user`, `account` and `session` tables are verified against the real library by
 * `auth.integration.test.ts`, which runs a real sign-up, sign-in and session lookup against
 * Postgres. Run it with `TEST_DATABASE_URL` set (see the file header); it skips itself when
 * that variable is absent so CI needs no database.
 *
 * `verification` is NOT covered: no flow this app enables (email verification, password
 * reset) writes to it, so its columns have not been exercised against the library. Treat
 * them as unverified until one of those flows is turned on.
 */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull(),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', {
      withTimezone: true,
    }),
    scope: text('scope'),
    /** Hashed password for the email+password provider. Never a plaintext value. */
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('account_user_id_idx').on(table.userId),
    // A provider identity is the pair (provider_id, account_id). Better Auth throws at runtime
    // when that pair resolves to more than one row, so keep the duplicate impossible in the
    // database rather than discovering it mid-sign-in.
    unique('account_provider_account_unique').on(
      table.providerId,
      table.accountId,
    ),
  ],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  // Verification and password-reset lookups filter by identifier; without this they scan
  // every token row.
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

/**
 * One row per CV per user. The composite primary key is (user_id, id): document ids are
 * generated on the device, so they are only unique within a user — two different users can
 * both own a document called `cv1`.
 *
 * This key is a *uniqueness* constraint, NOT authorization. It only prevents a duplicate
 * `(user_id, id)` pair; it does not stop two users from using the same `id`, and it does not
 * stop a write from naming another user's `user_id`. Every query must therefore be scoped to
 * the authenticated user (`where(eq(documents.userId, session.user.id))`) in the sync route.
 * When that route lands, consider a row-level-security policy as a second line of defence.
 */
export const documents = pgTable(
  'documents',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    /** ms epoch of the device write; the last-write-wins clock. */
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
    /** Tombstone. Kept so a deletion can reach other devices instead of being re-uploaded. */
    deleted: boolean('deleted').notNull().default(false),
    /** Content fingerprint from `hashText()`, used to break timestamp ties. */
    hash: text('hash').notNull(),
    /** The CV body. NULL for a tombstone: the row only carries sync metadata. */
    body: jsonb('body'),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index('documents_user_updated_idx').on(table.userId, table.updatedAt),
    // `deleted` and `body IS NULL` are both tombstone markers, so they must not disagree:
    // a half-written tombstone would sync as a live document with no content.
    check(
      'documents_tombstone_has_no_body',
      sql`${table.deleted} = (${table.body} IS NULL)`,
    ),
  ],
);

/**
 * AI credit balance. One row per user, created on the first purchase. Users without a row have
 * no paid credits and only the free daily quota. The CHECK keeps a race from spending below zero.
 */
export const aiCredits = pgTable(
  'ai_credits',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    balance: integer('balance').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('ai_credits_balance_not_negative', sql`${table.balance} >= 0`),
  ],
);

/**
 * QRIS purchases of credit packs through the MeowPay panel. `id` is the panel's order id.
 * Status only moves pending → paid/expired/cancelled; expired/cancelled/reversed → paid (a late
 * payment still counts); paid → reversed (the money was pulled back).
 */
export const creditPayments = pgTable(
  'credit_payments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    packId: text('pack_id').notNull(),
    credits: integer('credits').notNull(),
    /** List price of the pack. */
    price: integer('price').notNull(),
    /** What the buyer pays: the price, or a little less when another buyer holds that amount. */
    amount: integer('amount').notNull(),
    qrString: text('qr_string').notNull(),
    status: text('status').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('credit_payments_user_idx').on(table.userId, table.createdAt),
    check(
      'credit_payments_status',
      sql`${table.status} in ('pending', 'paid', 'expired', 'cancelled', 'reversed')`,
    ),
    check(
      'credit_payments_amount',
      sql`${table.amount} > 0 and ${table.amount} <= ${table.price} and ${table.credits} > 0`,
    ),
  ],
);

/**
 * Daily pageview counter, one row per day per path group. Deliberately no IP, no cookie,
 * no user agent: this answers "how many visits", never "who". Created by migration 0003
 * and also by `CREATE TABLE IF NOT EXISTS` on first write, so counting works even before
 * the migration is applied by hand.
 */
export const pageviewDaily = pgTable(
  'pageview_daily',
  {
    /** Calendar day in Asia/Jakarta, the audience's timezone. */
    day: date('day').notNull(),
    pathGroup: text('path_group').notNull(),
    views: integer('views').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.day, table.pathGroup] })],
);

/**
 * Email subscribers for the weekly new-jobs digest. Double opt-in: a row starts `pending`,
 * the confirm link flips it to `confirmed`, the unsubscribe page flips it to
 * `unsubscribed`. Only token hashes are stored, never raw tokens; each digest mints a
 * fresh unsubscribe token. Created by migration 0004 and also by
 * `CREATE TABLE IF NOT EXISTS` on first write, like `pageview_daily`.
 */
export const subscribers = pgTable(
  'subscribers',
  {
    id: text('id').primaryKey(),
    /** Lowercase, unique. One row per address, whatever its status. */
    email: text('email').notNull().unique(),
    status: text('status').notNull().default('pending'),
    confirmTokenHash: text('confirm_token_hash'),
    /** Confirm link expiry, 48 hours after issue. Null on old rows means dead. */
    confirmTokenExpiresAt: timestamp('confirm_token_expires_at', {
      withTimezone: true,
    }),
    unsubscribeTokenHash: text('unsubscribe_token_hash'),
    /** Last digest period sent: ISO week (YYYY-Www) weekly, Jakarta date daily. A rerun never double-sends. */
    lastDigestWeek: text('last_digest_week'),
    /** Alert keywords, comma joined lowercase. Null means all new jobs. */
    keywords: text('keywords'),
    pendingKeywords: text('pending_keywords'),
    /** Digest frequency. Old rows default to weekly (migration 0008). */
    frequency: text('frequency').notNull().default('weekly'),
    pendingFrequency: text('pending_frequency'),
    /** Alert city, lowercase. Null means all cities. */
    city: text('city'),
    pendingCity: text('pending_city'),
    /** Last confirm email sent, for the per-address resend cooldown. */
    lastConfirmSentAt: timestamp('last_confirm_sent_at', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  },
  (table) => [
    index('subscribers_status_idx').on(table.status),
    check(
      'subscribers_status',
      sql`${table.status} in ('pending', 'confirmed', 'unsubscribed')`,
    ),
    check(
      'subscribers_frequency',
      sql`${table.frequency} in ('weekly', 'daily')`,
    ),
    check(
      'subscribers_pending_frequency',
      sql`${table.pendingFrequency} is null or ${table.pendingFrequency} in ('weekly', 'daily')`,
    ),
  ],
);

/**
 * Job application status and bookmark per user per job URL. Status and saved
 * carry separate device timestamps, last write wins per field. A null status
 * is a tombstone so a cleared status reaches other devices.
 */
export const jobApplications = pgTable(
  'job_applications',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    jobUrl: text('job_url').notNull(),
    status: text('status'),
    statusUpdatedAt: bigint('status_updated_at', { mode: 'number' }).notNull(),
    saved: boolean('saved').notNull().default(false),
    savedUpdatedAt: bigint('saved_updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.jobUrl] }),
    check(
      'job_applications_status',
      sql`${table.status} is null or ${table.status} in ('tersimpan', 'melamar', 'dipanggil', 'ditolak', 'diterima')`,
    ),
  ],
);

/**
 * Antrean lamaran pemilik, satu baris per URL lowongan. Bukan data pengguna
 * publik: akses digerbang email pemilik atau token scan di lib/lamaran.ts.
 * Tabel dibuat juga oleh ensureLamaranTable, pola yang sama dengan
 * subscribers dan job_applications.
 */
export const lamaranQueue = pgTable(
  'lamaran_queue',
  {
    jobUrl: text('job_url').primaryKey(),
    company: text('company').notNull(),
    title: text('title').notNull(),
    location: text('location').notNull().default(''),
    ats: text('ats').notNull().default(''),
    score: integer('score').notNull().default(0),
    reasons: jsonb('reasons').notNull().default([]),
    domicileNote: text('domicile_note').notNull().default(''),
    status: text('status').notNull().default('antre'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    check(
      'lamaran_queue_status',
      sql`${table.status} in ('antre', 'siap', 'terkirim', 'dibalas', 'interview', 'ditolak', 'dilewati')`,
    ),
  ],
);
