import { matchKeywords } from '@/lib/cv/analysis/keywords';
import { jobSlug, salaryLabel, type HunterJob } from '@/lib/cv/hunter';
import { emptyCV } from '@/lib/cv/model';
import {
  countFeedStats,
  countSources,
  noDegreeText,
  noExperienceText,
  postedTime,
  salaryAtLeastIdr,
} from '@/app/lowongan/job-filters';
import { isRemoteJob, siteName } from '@/app/lowongan/job-meta';

/**
 * MCP server Ayo Kerja, read-only dan publik.
 *
 * Agent luar (Claude, Cursor, dan klien MCP lain) bisa mencari lowongan,
 * membaca detail, melihat statistik feed, dan mencocokkan teks CV dengan
 * satu lowongan. Tidak ada tool kirim lamaran, tidak ada akses akun,
 * tidak ada tulis apa pun. Teks CV yang dikirim ke match_cv hanya dipakai
 * untuk hitungan saat itu juga dan tidak disimpan.
 *
 * Transport: streamable HTTP, satu pesan JSON-RPC per POST. Tanpa sesi,
 * tanpa stream SSE, jadi GET dan DELETE dijawab 405 di route.
 */

export const MCP_PROTOCOL_VERSION = '2025-03-26';
const SUPPORTED_PROTOCOLS = new Set(['2024-11-05', '2025-03-26', '2025-06-18']);

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;
const MAX_CV_CHARS = 50_000;
const SEARCH_DESCRIPTION_CHARS = 300;
const MAX_QUERY_CHARS = 100;
const MAX_CITY_CHARS = 100;

type JsonRpcId = string | number | null;

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: JsonRpcId;
  result?: unknown;
  error?: { code: number; message: string };
}

const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({
  jsonrpc: '2.0',
  id,
  result,
});

const err = (
  id: JsonRpcId,
  code: number,
  message: string,
): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const TOOLS = [
  {
    name: 'search_jobs',
    title: 'Cari lowongan',
    description:
      'Cari lowongan di feed Ayo Kerja. Query dicocokkan ke judul, perusahaan, lokasi, dan deskripsi. Hasil urut terbaru, deskripsi dipotong, pakai get_job untuk teks penuh.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          maxLength: MAX_QUERY_CHARS,
          description: 'Kata kunci, misal "react" atau "admin".',
        },
        work_mode: {
          type: 'string',
          enum: ['all', 'remote', 'onsite'],
          description: 'Cara kerja. Default all.',
        },
        city: {
          type: 'string',
          maxLength: MAX_CITY_CHARS,
          description: 'Kota atau lokasi, misal "Semarang".',
        },
        min_salary_idr_monthly: {
          type: 'number',
          description:
            'Gaji minimum IDR per bulan. Hanya lowongan bergaji IDR bulanan yang dibandingkan, mata uang lain tidak dikonversi.',
        },
        no_experience: {
          type: 'boolean',
          description:
            'Hanya lowongan yang deskripsinya jelas membuka tanpa pengalaman.',
        },
        no_degree: {
          type: 'boolean',
          description:
            'Hanya lowongan yang deskripsinya jelas membuka tanpa ijazah.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_LIMIT,
          description: `Jumlah hasil, default ${DEFAULT_LIMIT}, maksimal ${MAX_LIMIT}.`,
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_job',
    title: 'Detail lowongan',
    description:
      'Ambil satu lowongan dengan deskripsi penuh, dari job_url hasil search_jobs atau id slug-nya.',
    inputSchema: {
      type: 'object',
      properties: {
        job_url: {
          type: 'string',
          description: 'URL lowongan di sumber aslinya.',
        },
        id: { type: 'string', description: 'Id slug dari hasil search_jobs.' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'job_stats',
    title: 'Statistik feed',
    description:
      'Angka feed saat ini: total, remote, onsite, bergaji, sumber, dan jumlah per sumber.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'match_cv',
    title: 'Cocokkan CV',
    description:
      'Cocokkan teks CV dengan satu lowongan. Skor dari kata kunci skill di deskripsi yang disebut CV, sama dengan Job Match di situs. Teks CV tidak disimpan.',
    inputSchema: {
      type: 'object',
      properties: {
        cv_text: {
          type: 'string',
          description: `Teks CV polos, maksimal ${MAX_CV_CHARS} karakter.`,
        },
        job_url: {
          type: 'string',
          description: 'URL lowongan di sumber aslinya.',
        },
        id: { type: 'string', description: 'Id slug dari hasil search_jobs.' },
      },
      required: ['cv_text'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
] as const;

function jobView(job: HunterJob, full: boolean) {
  return {
    id: jobSlug(job),
    title: job.title,
    company: job.company,
    location: job.location,
    work_mode: isRemoteJob(job) ? 'remote' : 'onsite',
    job_type: job.jobType || null,
    source: siteName(job.site),
    date_posted: job.datePosted || null,
    last_checked: job.lastChecked || null,
    salary: job.salary
      ? { ...job.salary, label: salaryLabel(job.salary) }
      : null,
    job_url: job.jobUrl,
    description: full
      ? job.description
      : job.description.slice(0, SEARCH_DESCRIPTION_CHARS),
  };
}

function findJob(
  jobs: HunterJob[],
  args: Record<string, unknown>,
): HunterJob | null {
  const hasUrl = args.job_url !== undefined;
  const hasId = args.id !== undefined;
  if (hasUrl === hasId)
    throw new InvalidParams('Kirim tepat satu dari job_url atau id');
  const url = hasUrl ? stringArg(args, 'job_url')?.trim() : '';
  const id = hasId ? stringArg(args, 'id')?.trim() : '';
  if (hasUrl && !url) throw new InvalidParams('job_url tidak boleh kosong');
  if (hasId && !id) throw new InvalidParams('id tidak boleh kosong');
  if (url) return jobs.find((job) => job.jobUrl === url) ?? null;
  return jobs.find((job) => jobSlug(job) === id) ?? null;
}

class InvalidParams extends Error {}

/**
 * Origin browser hanya diterima dari host yang sama lewat https.
 * Localhost http tetap boleh buat pengembangan lokal.
 */
export function isOriginAllowed(origin: string, requestUrl: string): boolean {
  try {
    const from = new URL(origin);
    const to = new URL(requestUrl);
    if (from.host !== to.host) return false;
    if (from.protocol === 'https:') return true;
    return (
      from.protocol === 'http:' &&
      (from.hostname === 'localhost' || from.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

function rejectUnknownArgs(
  args: Record<string, unknown>,
  allowed: string[],
): void {
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key))
      throw new InvalidParams(`Argumen tidak dikenal: ${key}`);
  }
}

function stringArg(
  args: Record<string, unknown>,
  name: string,
): string | undefined {
  const value = args[name];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new InvalidParams(`${name} harus teks`);
  return value;
}

function boolArg(
  args: Record<string, unknown>,
  name: string,
): boolean | undefined {
  const value = args[name];
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean')
    throw new InvalidParams(`${name} harus boolean`);
  return value;
}

// Teks pencarian lowercase dihitung sekali per array feed dari cache,
// bukan diulang untuk semua lowongan pada tiap request.
const searchIndex = new WeakMap<
  HunterJob[],
  { text: string; location: string }[]
>();

function indexFor(jobs: HunterJob[]) {
  let index = searchIndex.get(jobs);
  if (!index) {
    index = jobs.map((job) => ({
      text: `${job.title} ${job.company} ${job.location} ${job.description}`.toLowerCase(),
      location: job.location.toLowerCase(),
    }));
    searchIndex.set(jobs, index);
  }
  return index;
}

function searchJobs(jobs: HunterJob[], args: Record<string, unknown>) {
  rejectUnknownArgs(args, [
    'query',
    'work_mode',
    'city',
    'min_salary_idr_monthly',
    'no_experience',
    'no_degree',
    'limit',
  ]);
  const rawQuery = stringArg(args, 'query') ?? '';
  if (rawQuery.length > MAX_QUERY_CHARS)
    throw new InvalidParams(`query maksimal ${MAX_QUERY_CHARS} karakter`);
  const query = rawQuery.trim().toLowerCase();
  const workMode = stringArg(args, 'work_mode') ?? 'all';
  if (!['all', 'remote', 'onsite'].includes(workMode))
    throw new InvalidParams('work_mode harus all, remote, atau onsite');
  const rawCity = stringArg(args, 'city') ?? '';
  if (rawCity.length > MAX_CITY_CHARS)
    throw new InvalidParams(`city maksimal ${MAX_CITY_CHARS} karakter`);
  const city = rawCity.trim().toLowerCase();
  const minSalary = args.min_salary_idr_monthly;
  if (
    minSalary !== undefined &&
    (typeof minSalary !== 'number' ||
      !Number.isFinite(minSalary) ||
      minSalary < 0)
  )
    throw new InvalidParams('min_salary_idr_monthly harus angka positif');
  const noExperience = boolArg(args, 'no_experience') ?? false;
  const noDegree = boolArg(args, 'no_degree') ?? false;
  const rawLimit = args.limit;
  if (
    rawLimit !== undefined &&
    (typeof rawLimit !== 'number' || !Number.isInteger(rawLimit))
  )
    throw new InvalidParams('limit harus bilangan bulat');
  if (rawLimit !== undefined && (rawLimit < 1 || rawLimit > MAX_LIMIT))
    throw new InvalidParams(`limit harus 1 sampai ${MAX_LIMIT}`);
  const limit = rawLimit ?? DEFAULT_LIMIT;

  const index = indexFor(jobs);
  const matched = jobs.filter((job, i) => {
    if (workMode === 'remote' && !isRemoteJob(job)) return false;
    if (workMode === 'onsite' && isRemoteJob(job)) return false;
    if (city && !index[i].location.includes(city)) return false;
    if (query && !index[i].text.includes(query)) return false;
    if (minSalary !== undefined && !salaryAtLeastIdr(job, minSalary))
      return false;
    if (noExperience && !noExperienceText(job)) return false;
    if (noDegree && !noDegreeText(job)) return false;
    return true;
  });
  const sorted = [...matched].sort((a, b) => postedTime(b) - postedTime(a));
  return {
    total_matched: sorted.length,
    returned: Math.min(limit, sorted.length),
    jobs: sorted.slice(0, limit).map((job) => jobView(job, false)),
  };
}

function callTool(
  jobs: HunterJob[],
  name: string,
  args: Record<string, unknown>,
): unknown {
  switch (name) {
    case 'search_jobs':
      return searchJobs(jobs, args);
    case 'get_job': {
      rejectUnknownArgs(args, ['job_url', 'id']);
      const job = findJob(jobs, args);
      if (!job)
        throw new InvalidParams(
          'Lowongan tidak ditemukan, kirim job_url atau id dari search_jobs',
        );
      return jobView(job, true);
    }
    case 'job_stats': {
      rejectUnknownArgs(args, []);
      const stats = countFeedStats(jobs);
      return {
        total: stats.total,
        remote: stats.remote,
        onsite: stats.onsite,
        with_salary: stats.withSalary,
        sources: stats.sources,
        checked_still_open: stats.checked,
        by_source: Object.fromEntries(countSources(jobs)),
      };
    }
    case 'match_cv': {
      rejectUnknownArgs(args, ['cv_text', 'job_url', 'id']);
      const cvText = stringArg(args, 'cv_text');
      if (!cvText || !cvText.trim())
        throw new InvalidParams('cv_text wajib diisi');
      if (cvText.length > MAX_CV_CHARS)
        throw new InvalidParams(`cv_text maksimal ${MAX_CV_CHARS} karakter`);
      const job = findJob(jobs, args);
      if (!job)
        throw new InvalidParams(
          'Lowongan tidak ditemukan, kirim job_url atau id dari search_jobs',
        );
      const cv = emptyCV();
      cv.professionalSummary = cvText;
      const match = matchKeywords(cv, job.description);
      return {
        job: jobView(job, false),
        score: match.score,
        keywords: match.keywords,
        matched: match.matched,
        missing: match.missing,
        note:
          match.score === null
            ? 'Skor kosong karena deskripsi lowongan tidak memuat kata kunci skill yang dikenali.'
            : 'Skor dari kata kunci skill di deskripsi yang disebut teks CV. Teks CV tidak disimpan.',
      };
    }
    default:
      throw new InvalidParams(`Tool tidak dikenal: ${name}`);
  }
}

/**
 * Tangani satu pesan JSON-RPC. Mengembalikan null untuk notifikasi,
 * yang dijawab 202 tanpa body oleh route.
 */
export function handleMcpMessage(
  message: unknown,
  jobs: HunterJob[],
): JsonRpcResponse | null {
  if (!isRecord(message))
    return err(null, -32600, 'Pesan harus objek JSON-RPC');
  const rawId = message.id;
  const id: JsonRpcId =
    typeof rawId === 'string' || typeof rawId === 'number' ? rawId : null;
  const isNotification = !('id' in message);
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string')
    return isNotification
      ? null
      : err(id, -32600, 'Pesan harus JSON-RPC 2.0 dengan method teks');
  if (isNotification) return null;

  const params = isRecord(message.params) ? message.params : {};
  switch (message.method) {
    case 'initialize': {
      const requested =
        typeof params.protocolVersion === 'string'
          ? params.protocolVersion
          : '';
      return ok(id, {
        protocolVersion: SUPPORTED_PROTOCOLS.has(requested)
          ? requested
          : MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'ayo-kerja', title: 'Ayo Kerja', version: '1.0.0' },
        instructions:
          'Feed lowongan Ayo Kerja, read-only. Cari dengan search_jobs, baca detail dengan get_job, cocokkan teks CV dengan match_cv. Lamaran dikirim pengguna sendiri di sumber aslinya.',
      });
    }
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: TOOLS });
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = params.arguments === undefined ? {} : params.arguments;
      if (!name || !isRecord(args))
        return err(
          id,
          -32602,
          'tools/call butuh name teks dan arguments objek',
        );
      try {
        const structured = callTool(jobs, name, args);
        return ok(id, {
          content: [{ type: 'text', text: JSON.stringify(structured) }],
          structuredContent: structured,
          isError: false,
        });
      } catch (error) {
        if (error instanceof InvalidParams)
          return err(id, -32602, error.message);
        throw error;
      }
    }
    default:
      return err(id, -32601, `Method tidak dikenal: ${message.method}`);
  }
}
