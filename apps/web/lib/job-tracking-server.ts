import { eq, sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { jobApplications } from './sync/schema';
import type { JobTrackingEntry } from './job-tracking';

/** Entries one account may hold. Per-request caps alone grow without bound. */
export const MAX_TRACKING_PER_USER = 2000;

/**
 * Quota verdict for one batch. An account already over the cap may still
 * send a batch that does not grow its entry count.
 */
export function trackingQuotaExceeded(
  current: number,
  projected: number,
): boolean {
  return projected > MAX_TRACKING_PER_USER && projected > current;
}

export class TrackingQuotaError extends Error {
  constructor() {
    super(
      `Kuota lamaran tercapai (maks ${MAX_TRACKING_PER_USER} entri per akun).`,
    );
    this.name = 'TrackingQuotaError';
  }
}

/** Tabel dibuat sekali per proses, sama seperti subscribers. */
const globalForTracking = globalThis as unknown as {
  gencvTrackingTable?: Promise<void>;
};

export function ensureTrackingTable(db: Database): Promise<void> {
  if (!globalForTracking.gencvTrackingTable) {
    globalForTracking.gencvTrackingTable = db
      .execute(
        sql`CREATE TABLE IF NOT EXISTS job_applications (
          user_id text NOT NULL REFERENCES "user"(id) ON DELETE cascade,
          job_url text NOT NULL,
          status text CHECK (status is null or status in ('tersimpan', 'melamar', 'dipanggil', 'ditolak', 'diterima')),
          status_updated_at bigint NOT NULL,
          saved boolean NOT NULL DEFAULT false,
          saved_updated_at bigint NOT NULL,
          PRIMARY KEY (user_id, job_url)
        )`,
      )
      .then(
        () => undefined,
        (error) => {
          globalForTracking.gencvTrackingTable = undefined;
          throw error;
        },
      );
  }
  return globalForTracking.gencvTrackingTable;
}

/**
 * Terapkan entri perangkat ke akun ini saja. Per field, jam terbaru menang.
 * userId selalu dari sesi, tidak pernah dari body permintaan.
 */
export async function applyTracking(
  db: Database,
  userId: string,
  entries: JobTrackingEntry[],
): Promise<JobTrackingEntry[]> {
  await ensureTrackingTable(db);
  // One transaction under a per-account advisory lock: the quota check and
  // the writes must be atomic, or parallel rounds each pass the check and
  // together grow past the cap.
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('gencv-tracking'), hashtext(${userId}))`,
    );
    const owned = await tx
      .select({ jobUrl: jobApplications.jobUrl })
      .from(jobApplications)
      .where(eq(jobApplications.userId, userId));
    const urls = new Set(owned.map((row) => row.jobUrl));
    const current = urls.size;
    for (const entry of entries) urls.add(entry.jobUrl);
    if (trackingQuotaExceeded(current, urls.size)) {
      throw new TrackingQuotaError();
    }

    for (const entry of entries) {
      await tx
        .insert(jobApplications)
        .values({ userId, ...entry })
        .onConflictDoUpdate({
          target: [jobApplications.userId, jobApplications.jobUrl],
          set: {
            status: sql`CASE WHEN excluded.status_updated_at > job_applications.status_updated_at THEN excluded.status ELSE job_applications.status END`,
            statusUpdatedAt: sql`GREATEST(job_applications.status_updated_at, excluded.status_updated_at)`,
            saved: sql`CASE WHEN excluded.saved_updated_at > job_applications.saved_updated_at THEN excluded.saved ELSE job_applications.saved END`,
            savedUpdatedAt: sql`GREATEST(job_applications.saved_updated_at, excluded.saved_updated_at)`,
          },
        });
    }
    const rows = await tx
      .select()
      .from(jobApplications)
      .where(eq(jobApplications.userId, userId));
    return rows.map(({ userId: _userId, ...entry }) => ({
      ...entry,
      status: entry.status as JobTrackingEntry['status'],
    }));
  });
}
