'use client';

import { mergeTracking, type JobTrackingEntry } from '@/lib/job-tracking';
import { authClient } from '@/lib/sync/auth-client';
import { APPLICATIONS_KEY, parseApplications } from './applications';
import { SAVED_KEY } from './job-list-types';

/**
 * Data lokal status lamaran dan bookmark, plus sinkron ke akun.
 * Kunci lama gencv:applications dan gencv:saved-jobs tetap ditulis
 * sebagai cermin. Kunci baru menyimpan jam ubah dan tombstone.
 */
export const TRACKING_KEY = 'gencv:job-tracking';
export const TRACKING_EVENT = 'gencv:job-tracking-changed';

function readTracking(): JobTrackingEntry[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(TRACKING_KEY) ?? '[]',
    );
    return Array.isArray(parsed)
      ? parsed.filter(
          (e): e is JobTrackingEntry =>
            typeof e === 'object' && e !== null && 'jobUrl' in e,
        )
      : [];
  } catch {
    return [];
  }
}

/** Entri lokal, dengan migrasi data lama yang belum punya jam ubah. */
export function loadTracking(): JobTrackingEntry[] {
  const entries = readTracking();
  const known = new Set(entries.map((e) => e.jobUrl));
  const legacy: JobTrackingEntry[] = [];
  try {
    for (const [jobUrl, status] of parseApplications(
      localStorage.getItem(APPLICATIONS_KEY),
    )) {
      if (!known.has(jobUrl)) {
        legacy.push({
          jobUrl,
          status,
          statusUpdatedAt: 1,
          saved: false,
          savedUpdatedAt: 0,
        });
        known.add(jobUrl);
      }
    }
    const savedRaw: unknown = JSON.parse(
      localStorage.getItem(SAVED_KEY) ?? '[]',
    );
    if (Array.isArray(savedRaw)) {
      for (const jobUrl of savedRaw) {
        if (typeof jobUrl === 'string' && !known.has(jobUrl)) {
          legacy.push({
            jobUrl,
            status: null,
            statusUpdatedAt: 0,
            saved: true,
            savedUpdatedAt: 1,
          });
          known.add(jobUrl);
        }
      }
    }
  } catch {
    // Data lama rusak: entri baru tetap dipakai.
  }
  return mergeTracking(entries, legacy);
}

export function saveTracking(entries: JobTrackingEntry[]): void {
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

/** Satu putaran sinkron bila sudah masuk. Diam bila belum masuk atau luring. */
export function syncTracking(): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const session = await authClient.getSession();
      if (!session.data?.user) return;
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ entries: loadTracking() }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        entries?: JobTrackingEntry[];
      };
      if (Array.isArray(data.entries)) {
        saveTracking(mergeTracking(loadTracking(), data.entries));
      }
    } catch {
      // Luring: data lokal tetap sumber, putaran berikut mencoba lagi.
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}
