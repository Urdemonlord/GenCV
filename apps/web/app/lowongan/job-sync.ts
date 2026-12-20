'use client';

import {
  isTrackingEntry,
  mergeTracking,
  type JobTrackingEntry,
} from '@/lib/job-tracking';
import { authClient } from '@/lib/sync/auth-client';
import { APPLICATIONS_KEY, parseApplications } from './applications';
import { SAVED_KEY } from './job-list-types';

/**
 * Data lokal status lamaran dan bookmark, plus sinkron ke akun.
 * Kunci lama gencv:applications dan gencv:saved-jobs tetap ditulis
 * sebagai cermin. Kunci baru menyimpan jam ubah dan tombstone.
 * Data lokal terikat akun pemiliknya: ganti akun tidak mengunggah
 * data akun sebelumnya, data lokal diganti data akun baru.
 */
export const TRACKING_KEY = 'gencv:job-tracking';
export const TRACKING_OWNER_KEY = 'gencv:job-tracking-owner';
export const TRACKING_EVENT = 'gencv:job-tracking-changed';

function readTracking(): JobTrackingEntry[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(TRACKING_KEY) ?? '[]',
    );
    return Array.isArray(parsed) ? parsed.filter(isTrackingEntry) : [];
  } catch {
    return [];
  }
}

/** Entri lokal, dengan migrasi data lama dari dua kunci sekaligus. */
export function loadTracking(): JobTrackingEntry[] {
  const entries = readTracking();
  const legacy = new Map<string, JobTrackingEntry>();
  const legacyEntry = (jobUrl: string): JobTrackingEntry => {
    const prev = legacy.get(jobUrl) ?? {
      jobUrl,
      status: null,
      statusUpdatedAt: 0,
      saved: false,
      savedUpdatedAt: 0,
    };
    legacy.set(jobUrl, prev);
    return prev;
  };
  try {
    for (const [jobUrl, status] of parseApplications(
      localStorage.getItem(APPLICATIONS_KEY),
    )) {
      const entry = legacyEntry(jobUrl);
      entry.status = status;
      entry.statusUpdatedAt = 1;
      if (status === 'tersimpan') {
        entry.saved = true;
        entry.savedUpdatedAt = 1;
      }
    }
    const savedRaw: unknown = JSON.parse(
      localStorage.getItem(SAVED_KEY) ?? '[]',
    );
    if (Array.isArray(savedRaw)) {
      for (const jobUrl of savedRaw) {
        if (typeof jobUrl === 'string') {
          const entry = legacyEntry(jobUrl);
          entry.saved = true;
          entry.savedUpdatedAt = 1;
        }
      }
    }
  } catch {
    // Data lama rusak: entri baru tetap dipakai.
  }
  return mergeTracking(entries, [...legacy.values()]);
}

const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Buang tombstone tua supaya batch sinkron tidak tumbuh tanpa batas. */
export function pruneTracking(
  entries: JobTrackingEntry[],
  now: number = Date.now(),
): JobTrackingEntry[] {
  return entries.filter(
    (entry) =>
      entry.status !== null ||
      entry.saved ||
      Math.max(entry.statusUpdatedAt, entry.savedUpdatedAt) >
        now - TOMBSTONE_TTL_MS,
  );
}

export function saveTracking(rawEntries: JobTrackingEntry[]): void {
  const entries = pruneTracking(rawEntries);
  try {
    localStorage.setItem(TRACKING_KEY, JSON.stringify(entries));
    const applications: Record<string, string> = {};
    const saved: string[] = [];
    for (const entry of entries) {
      if (entry.status) applications[entry.jobUrl] = entry.status;
      if (entry.saved) saved.push(entry.jobUrl);
    }
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(applications));
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  } catch {
    // Penyimpanan penuh: perubahan tetap hidup di sesi ini lewat event.
  }
  window.dispatchEvent(new CustomEvent(TRACKING_EVENT));
}

export function updateTracking(
  jobUrl: string,
  patch: Partial<Pick<JobTrackingEntry, 'status' | 'saved'>>,
): JobTrackingEntry[] {
  const now = Date.now();
  const entries = loadTracking();
  const prev = entries.find((e) => e.jobUrl === jobUrl) ?? {
    jobUrl,
    status: null,
    statusUpdatedAt: 0,
    saved: false,
    savedUpdatedAt: 0,
  };
  const next: JobTrackingEntry = {
    ...prev,
    ...(patch.status !== undefined
      ? { status: patch.status, statusUpdatedAt: now }
      : {}),
    ...(patch.saved !== undefined
      ? { saved: patch.saved, savedUpdatedAt: now }
      : {}),
  };
  const merged = mergeTracking(entries, [next]);
  saveTracking(merged);
  void syncTracking();
  return merged;
}

let syncing: Promise<void> | null = null;
let syncDirty = false;

/**
 * Satu putaran sinkron bila sudah masuk. Diam bila belum masuk atau luring.
 * Perubahan saat putaran berjalan memicu putaran berikutnya.
 */
export function syncTracking(): Promise<void> {
  if (syncing) {
    syncDirty = true;
    return syncing;
  }
  syncing = (async () => {
    try {
      do {
        syncDirty = false;
        const session = await authClient.getSession();
        const userId = session.data?.user?.id;
        if (!userId) return;
        const owner = localStorage.getItem(TRACKING_OWNER_KEY);
        const sameAccount = !owner || owner === userId;
        const response = await fetch('/api/applications', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            entries: sameAccount ? loadTracking().slice(-1000) : [],
          }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          entries?: JobTrackingEntry[];
        };
        if (Array.isArray(data.entries)) {
          const server = data.entries.filter(isTrackingEntry);
          saveTracking(
            sameAccount ? mergeTracking(loadTracking(), server) : server,
          );
          localStorage.setItem(TRACKING_OWNER_KEY, userId);
        }
      } while (syncDirty);
    } catch {
      // Luring: data lokal tetap sumber, putaran berikut mencoba lagi.
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}
