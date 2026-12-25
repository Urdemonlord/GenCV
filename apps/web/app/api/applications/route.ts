import { getAuth } from '@/lib/sync/auth';
import { getDb } from '@/lib/sync/db';
import { isTrackingEntry, type JobTrackingEntry } from '@/lib/job-tracking';
import { applyTracking, TrackingQuotaError } from '@/lib/job-tracking-server';
import { readJsonCapped } from '@/lib/http-body';
import { rateLimit } from '@/lib/rate-limit';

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
  const limit = await rateLimit(`applications:${userId}`, 60, 60_000);
  if (!limit.ok) {
    return Response.json(
      {
        success: false,
        error: 'Terlalu banyak sinkronisasi. Coba lagi sebentar lagi.',
      },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }
  const parsed = await readJsonCapped(request, 1024 * 1024);
  if (!parsed.ok) {
    return Response.json(
      {
        success: false,
        error:
          parsed.reason === 'too-large'
            ? 'Body terlalu besar.'
            : 'Body bukan JSON yang valid.',
      },
      { status: parsed.reason === 'too-large' ? 413 : 400 },
    );
  }
  const entries = (parsed.value as { entries?: unknown } | null)?.entries;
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
  let merged;
  try {
    merged = await applyTracking(db, userId, valid);
  } catch (error) {
    if (error instanceof TrackingQuotaError) {
      return Response.json(
        { success: false, error: error.message },
        { status: 413 },
      );
    }
    throw error;
  }
  return Response.json({ success: true, entries: merged });
}
