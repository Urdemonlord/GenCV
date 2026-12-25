import { and, eq, sql } from 'drizzle-orm';
import { normalizeCV } from '@/lib/cv/normalize';
import type { Database } from './db';
import { hashText, winsOver, type SyncRecord } from './merge';
import { documents } from './schema';

/**
 * The server half of the sync protocol, kept out of the route so it can be tested against a
 * real Postgres without going through HTTP.
 *
 * The server owns exactly one rule: a write is accepted only if it wins the total order
 * (`winsOver`). It never decides *what* to transfer — that is the client's job (`planMerge`),
 * because only the client knows what its device holds. Putting merge logic in both places
 * would be two chances to disagree, and a disagreement here is a round that never converges.
 *
 * That is also why the rule is *not* re-expressed as a SQL `WHERE` in the upsert: a second
 * copy of the comparison in a second language is exactly the drift this design avoids.
 *
 * Every statement is scoped to `userId`. The composite primary key on `documents` is *not*
 * authorization — it only prevents a duplicate `(user_id, id)` pair — so without this scope a
 * caller could read or overwrite another user's CV by naming their `user_id`.
 */

/** Live documents one account may hold. A person has a handful of CVs; 100 is far past use. */
export const MAX_DOCUMENTS_PER_USER = 100;

/**
 * Quota verdict for one batch. An account already over the cap (legacy data)
 * may still send a batch that does not grow its live count, so updates and
 * deletes of its own documents are never locked out.
 */
export function quotaExceeded(
  currentLive: number,
  projectedLive: number,
): boolean {
  return projectedLive > MAX_DOCUMENTS_PER_USER && projectedLive > currentLive;
}

export class DocumentQuotaError extends Error {
  constructor() {
    super(
      `Kuota dokumen tercapai (maks ${MAX_DOCUMENTS_PER_USER} CV per akun).`,
    );
    this.name = 'DocumentQuotaError';
  }
}

export interface Upsert {
  id: string;
  updatedAt: number;
  deleted: boolean;
  hash: string;
  body: unknown | null;
}

export interface SyncOutcome {
  /** Every document the caller owns, metadata only. Feeds the client's `planMerge`. */
  records: SyncRecord[];
  /** Bodies for the ids the client asked for, and only for ids it actually owns. */
  documents: (SyncRecord & { body: unknown | null })[];
}

/** The four metadata columns. Selecting `body` for a metadata reply drags every JSONB out. */
const META = {
  id: documents.id,
  updatedAt: documents.updatedAt,
  deleted: documents.deleted,
  hash: documents.hash,
};

const toRecord = (row: SyncRecord): SyncRecord => ({
  id: row.id,
  updatedAt: row.updatedAt,
  deleted: row.deleted,
  hash: row.hash,
});

/**
 * Metadata for everything this user owns.
 *
 * Projected to the metadata columns on purpose: selecting the whole row would pull every JSONB
 * body out of Postgres to be discarded, on the request the client makes most often.
 */
export async function listRecords(
  db: Database,
  userId: string,
): Promise<SyncRecord[]> {
  const rows = await db
    .select(META)
    .from(documents)
    .where(eq(documents.userId, userId));
  return rows.map(toRecord);
}

/** Reads one document's metadata under a row lock, or `null` when it does not exist. */
async function lockOne(
  tx: Database,
  userId: string,
  id: string,
): Promise<SyncRecord | null> {
  const rows = await tx
    .select(META)
    .from(documents)
    .where(and(eq(documents.userId, userId), eq(documents.id, id)))
    .for('update');
  return rows[0] ? toRecord(rows[0]) : null;
}

/**
 * Normalises a body and derives its hash, instead of trusting the one the client sent.
 *
 * The hash decides conflicts, so a client-supplied hash that does not describe its own body
 * breaks the whole round: the client computes the hash of the *stored* (normalised) body, so
 * the two never agree and the same document is transferred again on every sync, forever. The
 * body is normalised here too, so the stored bytes and the hash always match.
 *
 * A tombstone has no body to hash; its `hash` only ever breaks a tie between two tombstones,
 * so it is left as sent.
 */
function canonicalize(upsert: Upsert): Upsert {
  if (upsert.deleted) return upsert;
  const body = normalizeCV(upsert.body);
  return { ...upsert, body, hash: hashText(JSON.stringify(body)) };
}

/**
 * Applies the client's writes, each accepted only if it wins the total order.
 *
 * The batch runs in one transaction under a per-account advisory lock, so the quota
 * check and the writes cannot be separated by a concurrent round of the same account.
 * Different accounts never block each other.
 *
 * The insert path is deliberately not a plain insert: `for('update')` locks nothing when the
 * row does not exist yet, so two rounds can both see "absent" and then race to insert the same
 * `(user_id, id)`. `onConflictDoNothing` let Postgres settle that race (it waits for the other
 * transaction), and a conflict is then re-read under a lock so the normal rule decides.
 */
export async function applyUpserts(
  db: Database,
  userId: string,
  upserts: Upsert[],
): Promise<void> {
  // One transaction for the whole batch, serialised per account with an
  // advisory lock. The quota check and the writes must be atomic: checking
  // the count outside the transaction let parallel rounds of one account
  // each pass the check and together grow past the cap.
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('gencv-sync'), hashtext(${userId}))`,
    );
    const existing = await listRecords(tx, userId);
    const live = new Set(existing.filter((r) => !r.deleted).map((r) => r.id));
    const currentLive = live.size;
    for (const upsert of upserts) {
      if (upsert.deleted) live.delete(upsert.id);
      else live.add(upsert.id);
    }
    if (quotaExceeded(currentLive, live.size)) throw new DocumentQuotaError();

    for (const raw of upserts) {
      const upsert = canonicalize(raw);
      const values = {
        userId,
        id: upsert.id,
        updatedAt: upsert.updatedAt,
        deleted: upsert.deleted,
        hash: upsert.hash,
        body: upsert.body,
      };

      const current = await lockOne(tx, userId, upsert.id);
      if (current) {
        // Same rule the client used, so both sides always reach the same verdict.
        if (!winsOver(upsert, toRecord(current))) continue;
        await tx
          .update(documents)
          .set(values)
          .where(
            and(eq(documents.userId, userId), eq(documents.id, upsert.id)),
          );
        continue;
      }

      const inserted = await tx
        .insert(documents)
        .values(values)
        .onConflictDoNothing()
        .returning({ id: documents.id });
      if (inserted.length > 0) continue;

      // Another round inserted the same document first. Re-read it under a lock and let the
      // ordinary rule decide, rather than overwriting a row we never looked at.
      const raced = await lockOne(tx, userId, upsert.id);
      if (raced && !winsOver(upsert, toRecord(raced))) continue;
      await tx
        .update(documents)
        .set(values)
        .where(and(eq(documents.userId, userId), eq(documents.id, upsert.id)));
    }
  });
}

/**
 * Metadata for everything the user owns, plus bodies for `want`.
 *
 * One query, not two. Reading the metadata and the bodies separately lets a concurrent sync
 * land in between, which would pair a fresh body with stale `updatedAt`/`hash` — and the
 * client hashes whatever it is given, so it would store a body whose hash describes a
 * different row and re-download it forever. A single statement sees one state of the table.
 *
 * `want` only decides which bodies come back; the metadata for every document is needed
 * anyway to feed the client's merge. Ids the user does not own simply do not appear — never
 * borrowed from another user.
 */
export async function readFor(
  db: Database,
  userId: string,
  want: string[],
): Promise<SyncOutcome> {
  const wanted = new Set(want);
  const rows = await db
    .select({ ...META, body: documents.body })
    .from(documents)
    .where(eq(documents.userId, userId));

  const records: SyncRecord[] = [];
  const documentsOut: (SyncRecord & { body: unknown | null })[] = [];
  for (const row of rows) {
    const record = toRecord(row);
    records.push(record);
    if (wanted.has(row.id))
      documentsOut.push({ ...record, body: row.body ?? null });
  }

  return { records, documents: documentsOut };
}
