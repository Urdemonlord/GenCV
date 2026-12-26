import { timingSafeEqual } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import type { Database } from './sync/db';
import { lamaranQueue } from './sync/schema';

/**
 * Antrean lamaran pemilik dan tracking statusnya.
 *
 * Satu pemilik saja, bukan fitur publik. Halaman dan API hanya terbuka untuk
 * sesi yang emailnya sama dengan LAMARAN_OWNER_EMAIL, atau Bearer
 * LAMARAN_TOKEN untuk scan harian dan agent. Tanpa env itu, endpoint
 * menjawab 404 seperti stats.
 *
 * Tombol setujui hanya menandai status siap. Web tidak mengirim form
 * perusahaan. Agent yang submit sesudahnya, lalu menandai terkirim.
 */

export const LAMARAN_OWNER_EMAIL_ENV = 'LAMARAN_OWNER_EMAIL';
export const LAMARAN_TOKEN_ENV = 'LAMARAN_TOKEN';

export const LAMARAN_STATUSES = [
  'antre',
  'siap',
  'terkirim',
  'dibalas',
  'interview',
  'ditolak',
  'dilewati',
] as const;
export type LamaranStatus = (typeof LAMARAN_STATUSES)[number];

export interface LamaranEntry {
  jobUrl: string;
  company: string;
  title: string;
  location: string;
  ats: string;
  score: number;
  reasons: string[];
  domicileNote: string;
  status: LamaranStatus;
  createdAt: number;
  updatedAt: number;
}

export interface LamaranInput {
  jobUrl: string;
  company: string;
  title: string;
  location?: string;
  ats?: string;
  score?: number;
  reasons?: string[];
  domicileNote?: string;
  status?: LamaranStatus;
}

function bearerMatches(
  authorization: string | null,
  env: Record<string, string | undefined>,
): boolean {
  const token = env[LAMARAN_TOKEN_ENV]?.trim();
  if (!token || !authorization) return false;
  const presented = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  const a = Buffer.from(presented);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isLamaranTokenAuthorized(
  authorization: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return bearerMatches(authorization, env);
}

export function isLamaranOwner(
  email: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const owner = env[LAMARAN_OWNER_EMAIL_ENV]?.trim().toLowerCase();
  if (!owner || !email) return false;
  return email.trim().toLowerCase() === owner;
}

export function isLamaranConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env[LAMARAN_OWNER_EMAIL_ENV]?.trim() || env[LAMARAN_TOKEN_ENV]?.trim(),
  );
}

const MAX_TEXT = 300;
const MAX_REASONS = 12;

function cleanText(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : null;
}

/** Validasi satu kandidat dari scan. URL wajib https, teks dibatasi. */
export function parseLamaranInput(value: unknown): LamaranInput | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const jobUrl = cleanText(raw.jobUrl, 1000);
  const company = cleanText(raw.company, 120);
  const title = cleanText(raw.title, 200);
  if (!jobUrl || !company || !title) return null;
  let url: URL;
  try {
    url = new URL(jobUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const optional = (value: unknown, max: number) =>
    value === undefined || value === '' ? '' : cleanText(value, max);
  const location = optional(raw.location, MAX_TEXT);
  const ats = optional(raw.ats, 40);
  const domicileNote = optional(raw.domicileNote, 500);
  if (location === null || ats === null || domicileNote === null) return null;
  const score =
    raw.score === undefined
      ? 0
      : typeof raw.score === 'number' &&
          Number.isFinite(raw.score) &&
          raw.score >= 0 &&
          raw.score <= 1000
        ? Math.round(raw.score)
        : null;
  if (score === null) return null;
  let reasons: string[] = [];
  if (raw.reasons !== undefined) {
    if (!Array.isArray(raw.reasons) || raw.reasons.length > MAX_REASONS)
      return null;
    for (const reason of raw.reasons) {
      const text = cleanText(reason, 200);
      if (!text) return null;
      reasons.push(text);
    }
  }
  let status: LamaranStatus = 'antre';
  if (raw.status !== undefined) {
    if (
      typeof raw.status !== 'string' ||
      !(LAMARAN_STATUSES as readonly string[]).includes(raw.status)
    )
      return null;
    status = raw.status as LamaranStatus;
  }
  return {
    jobUrl,
    company,
    title,
    location,
    ats,
    score,
    reasons,
    domicileNote,
    status,
  };
}

export function parseLamaranStatus(value: unknown): LamaranStatus | null {
  return typeof value === 'string' &&
    (LAMARAN_STATUSES as readonly string[]).includes(value)
    ? (value as LamaranStatus)
    : null;
}

const globalForLamaran = globalThis as unknown as {
  gencvLamaranTable?: Promise<void>;
};

export function ensureLamaranTable(db: Database): Promise<void> {
  if (!globalForLamaran.gencvLamaranTable) {
    globalForLamaran.gencvLamaranTable = db
      .execute(
        sql`CREATE TABLE IF NOT EXISTS lamaran_queue (
          job_url text PRIMARY KEY,
          company text NOT NULL,
          title text NOT NULL,
          location text NOT NULL DEFAULT '',
          ats text NOT NULL DEFAULT '',
          score integer NOT NULL DEFAULT 0,
          reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
          domicile_note text NOT NULL DEFAULT '',
          status text NOT NULL DEFAULT 'antre'
            CHECK (status in ('antre', 'siap', 'terkirim', 'dibalas', 'interview', 'ditolak', 'dilewati')),
          created_at bigint NOT NULL,
          updated_at bigint NOT NULL
        )`,
      )
      .then(
        () => undefined,
        (error) => {
          globalForLamaran.gencvLamaranTable = undefined;
          throw error;
        },
      );
  }
  return globalForLamaran.gencvLamaranTable;
}

function toEntry(row: typeof lamaranQueue.$inferSelect): LamaranEntry {
  return {
    jobUrl: row.jobUrl,
    company: row.company,
    title: row.title,
    location: row.location,
    ats: row.ats,
    score: row.score,
    reasons: Array.isArray(row.reasons) ? (row.reasons as string[]) : [],
    domicileNote: row.domicileNote,
    status: row.status as LamaranStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listLamaran(db: Database): Promise<LamaranEntry[]> {
  await ensureLamaranTable(db);
  const rows = await db
    .select()
    .from(lamaranQueue)
    .orderBy(desc(lamaranQueue.score), desc(lamaranQueue.updatedAt));
  return rows.map(toEntry);
}

/**
 * Masukkan kandidat scan. Baris yang sudah ada hanya diperbarui datanya,
 * statusnya tidak diturunkan. Status terkirim ke atas tidak pernah
 * dikembalikan ke antre oleh scan ulang.
 */
export async function upsertLamaran(
  db: Database,
  inputs: LamaranInput[],
  now = Date.now(),
): Promise<LamaranEntry[]> {
  await ensureLamaranTable(db);
  for (const input of inputs) {
    await db
      .insert(lamaranQueue)
      .values({
        jobUrl: input.jobUrl,
        company: input.company,
        title: input.title,
        location: input.location ?? '',
        ats: input.ats ?? '',
        score: input.score ?? 0,
        reasons: input.reasons ?? [],
        domicileNote: input.domicileNote ?? '',
        status: input.status ?? 'antre',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: lamaranQueue.jobUrl,
        set: {
          company: input.company,
          title: input.title,
          location: input.location ?? '',
          ats: input.ats ?? '',
          score: input.score ?? 0,
          reasons: input.reasons ?? [],
          domicileNote: input.domicileNote ?? '',
          updatedAt: now,
        },
      });
  }
  return listLamaran(db);
}

export async function setLamaranStatus(
  db: Database,
  jobUrl: string,
  status: LamaranStatus,
  now = Date.now(),
): Promise<LamaranEntry | null> {
  await ensureLamaranTable(db);
  const rows = await db
    .update(lamaranQueue)
    .set({ status, updatedAt: now })
    .where(eq(lamaranQueue.jobUrl, jobUrl))
    .returning();
  return rows[0] ? toEntry(rows[0]) : null;
}
