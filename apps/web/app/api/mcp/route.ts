import { readJsonCapped } from '@/lib/http-body';
import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import type { HunterJob } from '@/lib/cv/hunter';
import { clientIp } from '@/lib/client-ip';
import { rateLimit } from '@/lib/rate-limit';
import { handleMcpMessage, isOriginAllowed } from './mcp';

/**
 * Endpoint MCP Ayo Kerja di /api/mcp, streamable HTTP tanpa sesi.
 * Read-only dan publik, data dari cache feed yang sama dengan /lowongan.
 * Cap body menampung teks CV match_cv, rate limit per IP.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 256 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const rpcError = (code: number, message: string, status: number) =>
  json({ jsonrpc: '2.0', id: null, error: { code, message } }, status);

export async function POST(request: Request) {
  // Tolak Origin lintas situs, perlindungan DNS rebinding untuk klien browser.
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request.url))
    return rpcError(-32000, 'Origin tidak diizinkan', 403);

  const limit = await rateLimit(`mcp:${clientIp(request.headers)}`, 60, 60_000);
  if (!limit.ok)
    return rpcError(
      -32000,
      'Terlalu banyak permintaan, coba lagi sebentar',
      429,
    );

  const parsed = await readJsonCapped(request, MAX_BODY_BYTES);
  if (!parsed.ok)
    return rpcError(
      -32700,
      parsed.reason === 'too-large' ? 'Body terlalu besar' : 'JSON tidak valid',
      parsed.reason === 'too-large' ? 413 : 400,
    );

  // Feed hanya diambil untuk tools/call. initialize, ping, tools/list,
  // dan notifikasi tidak menunggu feed.
  const method =
    parsed.value && typeof parsed.value === 'object'
      ? (parsed.value as { method?: unknown }).method
      : undefined;
  let jobs: HunterJob[] = [];
  if (method === 'tools/call') {
    const feed = await fetchHunterFeed();
    if (!feed)
      return rpcError(-32000, 'Feed lowongan sedang tidak terjangkau', 503);
    jobs = feed.jobs;
  }

  try {
    const response = handleMcpMessage(parsed.value, jobs);
    if (!response) return new Response(null, { status: 202 });
    return json(response);
  } catch (error) {
    console.error('MCP gagal menangani pesan', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return rpcError(-32603, 'Kesalahan internal', 500);
  }
}

/** Tanpa stream SSE dan tanpa sesi, GET dan DELETE tidak dilayani. */
export function GET() {
  return rpcError(-32000, 'MCP ini hanya menerima POST', 405);
}

export function DELETE() {
  return rpcError(-32000, 'MCP ini tanpa sesi', 405);
}
