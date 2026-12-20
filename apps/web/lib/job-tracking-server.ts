import { eq, sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { jobApplications } from './sync/schema';
import type { JobTrackingEntry } from './job-tracking';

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
  for (const entry of entries) {
    await db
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
  const rows = await db
    .select()
    .from(jobApplications)
    .where(eq(jobApplications.userId, userId));
  return rows.map(({ userId: _userId, ...entry }) => ({
    ...entry,
    status: entry.status as JobTrackingEntry['status'],
  }));
}
