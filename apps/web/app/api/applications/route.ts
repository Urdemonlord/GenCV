import { getAuth } from '@/lib/sync/auth';
import { getDb } from '@/lib/sync/db';
import { isTrackingEntry, type JobTrackingEntry } from '@/lib/job-tracking';
import { applyTracking } from '@/lib/job-tracking-server';

/**
 * Sinkron status lamaran dan bookmark akun ini.
 * POST { entries } mengembalikan semua entri akun sesudah gabungan.
 * Tanpa sesi: 401. userId selalu dari sesi.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ENTRIES = 1000;
const MAX_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
  const auth = getAuth();
  const db = getDb();
  if (!auth || !db) {
    return Response.json(
      { success: false, error: 'Sinkronisasi belum dikonfigurasi.' },
      { status: 503 },
    );
  }
  const session = await auth.api.getSession({ headers: request.headers });
  const userId = session?.user.id;
  if (!userId) {
    return Response.json(
      { success: false, error: 'Perlu masuk dulu.' },
      { status: 401 },
    );
  }
  let entries: unknown;
  try {
    entries = ((await request.json()) as { entries?: unknown })?.entries;
  } catch {
    return Response.json(
      { success: false, error: 'Body bukan JSON yang valid.' },
      { status: 400 },
    );
  }
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) {
    return Response.json(
      { success: false, error: 'Field entries tidak valid.' },
      { status: 400 },
    );
  }
  const now = Date.now();
  const valid: JobTrackingEntry[] = [];
  for (const entry of entries) {
    if (!isTrackingEntry(entry)) {
      return Response.json(
        { success: false, error: 'Ada entri tidak valid.' },
        { status: 400 },
      );
    }
    if (
      entry.statusUpdatedAt > now + MAX_CLOCK_SKEW_MS ||
      entry.savedUpdatedAt > now + MAX_CLOCK_SKEW_MS
    ) {
      return Response.json(
        { success: false, error: 'Timestamp terlalu jauh di masa depan.' },
        { status: 400 },
      );
    }
    valid.push(entry);
  }
  const merged = await applyTracking(db, userId, valid);
  return Response.json({ success: true, entries: merged });
}
