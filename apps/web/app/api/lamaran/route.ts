import { readJsonCapped } from '@/lib/http-body';
import {
  isLamaranConfigured,
  isLamaranOwner,
  isLamaranTokenAuthorized,
  listLamaran,
  parseLamaranInput,
  parseLamaranStatus,
  setLamaranStatus,
  upsertLamaran,
  type LamaranInput,
} from '@/lib/lamaran';
import { rateLimit } from '@/lib/rate-limit';
import { getAuth } from '@/lib/sync/auth';
import { getDb } from '@/lib/sync/db';

/**
 * Antrean lamaran pemilik.
 * GET: sesi pemilik atau Bearer LAMARAN_TOKEN, daftar antrean dan tracking.
 * POST: Bearer token saja, hasil scan harian masuk antrean.
 * PATCH: sesi pemilik atau token, ubah status satu baris. Setujui dari web
 * menandai siap, agent yang submit sesudahnya.
 * Tanpa env pemilik dan token, atau bukan pemilik, jawab 404.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ENTRIES = 100;

async function authorized(request: Request): Promise<'owner' | 'token' | null> {
  if (!isLamaranConfigured()) return null;
  if (isLamaranTokenAuthorized(request.headers.get('authorization'))) {
    return 'token';
  }
  const auth = getAuth();
  if (!auth) return null;
  const session = await auth.api
    .getSession({ headers: request.headers })
    .catch(() => null);
  return isLamaranOwner(session?.user.email) ? 'owner' : null;
}

function notFound() {
  return new Response(null, { status: 404 });
}

export async function GET(request: Request) {
  if (!(await authorized(request))) return notFound();
  const db = getDb();
  if (!db)
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  return Response.json({ entries: await listLamaran(db) });
}

export async function POST(request: Request) {
  if (!isLamaranConfigured()) return notFound();
  if (!isLamaranTokenAuthorized(request.headers.get('authorization'))) {
    return notFound();
  }
  const limit = await rateLimit('lamaran:ingest', 30, 60_000);
  if (!limit.ok) {
    return Response.json(
      { error: 'Terlalu banyak kiriman. Coba lagi sebentar lagi.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }
  const db = getDb();
  if (!db)
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  const parsed = await readJsonCapped(request, 256 * 1024);
  if (!parsed.ok) {
    return Response.json(
      {
        error:
          parsed.reason === 'too-large'
            ? 'Body terlalu besar.'
            : 'Body bukan JSON yang valid.',
      },
      { status: parsed.reason === 'too-large' ? 413 : 400 },
    );
  }
  const raw = (parsed.value as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ENTRIES) {
    return Response.json(
      { error: 'Field entries tidak valid.' },
      { status: 400 },
    );
  }
  const entries: LamaranInput[] = [];
  for (const item of raw) {
    const entry = parseLamaranInput(item);
    if (!entry) {
      return Response.json(
        { error: 'Ada entri tidak valid.' },
        { status: 400 },
      );
    }
    entries.push(entry);
  }
  return Response.json({ entries: await upsertLamaran(db, entries) });
}

export async function PATCH(request: Request) {
  if (!(await authorized(request))) return notFound();
  const db = getDb();
  if (!db)
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  const parsed = await readJsonCapped(request, 16 * 1024);
  if (!parsed.ok) {
    return Response.json(
      {
        error:
          parsed.reason === 'too-large'
            ? 'Body terlalu besar.'
            : 'Body bukan JSON yang valid.',
      },
      { status: parsed.reason === 'too-large' ? 413 : 400 },
    );
  }
  const body = parsed.value as { jobUrl?: unknown; status?: unknown } | null;
  const status = parseLamaranStatus(body?.status);
  if (typeof body?.jobUrl !== 'string' || !status) {
    return Response.json({ error: 'Field tidak valid.' }, { status: 400 });
  }
  const entry = await setLamaranStatus(db, body.jobUrl, status);
  if (!entry) {
    return Response.json({ error: 'Baris tidak ditemukan.' }, { status: 404 });
  }
  return Response.json({ entry });
}
