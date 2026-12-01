'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { SAVED_KEY, type SavedJobs } from './job-list-types';

export function loadSaved(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string')
        : [],
    );
  } catch {
    return new Set();
  }
}

/**
 * "Tersimpan" disimpan di perangkat ini (localStorage), seperti CV — bukan
 * di akun, jadi tidak butuh login dan tidak hilang saat keluar.
 */
export function useSavedJobs(): SavedJobs {
  const { toast } = useToast();
  const [saved, setSaved] = useState<Set<string>>(new Set());

  // localStorage only exists in the browser: reading it during render would
  // break the static prerender of this page, the same reason CvList reads
  // its list inside an effect.
  useEffect(() => {
    setSaved(loadSaved());
  }, []);

  const toggleSaved = (jobUrl: string) => {
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(jobUrl)) {
        next.delete(jobUrl);
        toast({ title: 'Dihapus dari tersimpan' });
      } else {
        next.add(jobUrl);
        toast({
          title: 'Lowongan disimpan',
          description:
            'Tersimpan di perangkat ini, bisa dibuka dari menu Tersimpan.',
        });
      }
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify([...next]));
      } catch {
        // Penyimpanan penuh: status tombol tetap berubah di sesi ini.
      }
      return next;
    });
  };

  return { saved, toggleSaved };
}
