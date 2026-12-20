'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import type { SavedJobs } from './job-list-types';
import {
  loadTracking,
  syncTracking,
  TRACKING_EVENT,
  updateTracking,
} from './job-sync';

export function loadSaved(): Set<string> {
  return new Set(
    loadTracking()
      .filter((entry) => entry.saved)
      .map((entry) => entry.jobUrl),
  );
}

/**
 * Bookmark di perangkat ini, sinkron ke akun bila sudah masuk.
 * Keluar akun tidak menghapus data lokal.
 */
export function useSavedJobs(): SavedJobs {
  const { toast } = useToast();
  const [saved, setSaved] = useState<Set<string>>(new Set());

  useEffect(() => {
    const refresh = () => setSaved(loadSaved());
    refresh();
    void syncTracking();
    window.addEventListener(TRACKING_EVENT, refresh);
    return () => window.removeEventListener(TRACKING_EVENT, refresh);
  }, []);

  const toggleSaved = (jobUrl: string) => {
    const next = !loadSaved().has(jobUrl);
    updateTracking(jobUrl, { saved: next });
    toast(
      next
        ? {
            title: 'Lowongan disimpan',
            description:
              'Tersimpan di perangkat ini, sinkron ke akun bila sudah masuk.',
          }
        : { title: 'Dihapus dari tersimpan' },
    );
  };

  return { saved, toggleSaved };
}
