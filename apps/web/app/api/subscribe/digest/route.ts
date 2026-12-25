import { getDb } from '@/lib/sync/db';
import { SITE_URL } from '@/lib/seo';
import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import { readJsonCapped } from '@/lib/http-body';
import { jobSlug } from '@/lib/cv/hunter';
import {
  drizzleSubscriberStore,
  isDigestAuthorized,
  normalizeFrequency,
  sendDigest,
} from '@/lib/subscribe';

/**
 * Sends the new-jobs digest to confirmed subscribers of one frequency.
 * `POST` with `Authorization: Bearer <DIGEST_TOKEN>`, its own gate, separate from
 * the read-only STATS_TOKEN. Body `{"frequency":"daily"}` for the daily cron,
 * `{"frequency":"weekly"}` or no body for the weekly cron (old behaviour).
 * Without the token this answers 404. Safe to rerun in the same period:
 * subscribers already sent are skipped, and IRIS deduplicates on a
 * deterministic key. A daily run never sends to weekly subscribers.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isDigestAuthorized(request.headers.get('authorization'))) {
    return new Response(null, { status: 404 });
  }
  let frequencyRaw: unknown =
    new URL(request.url).searchParams.get('frequency') ?? undefined;
  const parsed = await readJsonCapped(request, 4096);
  if (parsed.ok) {
    const body = parsed.value as { frequency?: unknown } | null;
    if (body?.frequency !== undefined) frequencyRaw = body.frequency;
  }
  // Badan kosong atau rusak berarti mingguan, perilaku cron lama.
  const frequency =
    frequencyRaw === undefined ? 'weekly' : normalizeFrequency(frequencyRaw);
  if (!frequency) {
    return Response.json(
      { error: 'Frekuensi harus daily atau weekly.' },
      { status: 400 },
    );
  }
  const db = getDb();
  if (!db) {
    return Response.json(
      { error: 'Database belum dikonfigurasi.' },
      { status: 503 },
    );
  }
  const feed = await fetchHunterFeed();
  const digestJobs = [...(feed?.jobs ?? [])]
    .sort(
      (a, b) =>
        Date.parse(b.datePosted || b.lastChecked) -
        Date.parse(a.datePosted || a.lastChecked),
    )
    .slice(0, 1000)
    .map((job) => {
      const slug = jobSlug(job);
      return {
        title: job.title,
        company: job.company,
        description: job.description,
        location: job.location,
        url: slug ? `${SITE_URL}/lowongan/${slug}` : job.jobUrl,
      };
    });
  const result = await sendDigest({
    store: drizzleSubscriberStore(db),
    origin: SITE_URL,
    digestJobs: feed ? digestJobs : undefined,
    frequency,
  });
  return Response.json(result);
}
