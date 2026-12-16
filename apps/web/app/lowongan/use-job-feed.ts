'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import {
  HUNTER_FEED_URL,
  parseHunterJobs,
  type HunterJob,
} from '@/lib/cv/hunter';
import type { InitialFeed, JobFeed } from './job-list-types';

/**
 * Feed lowongan: otomatis dari hunter harian, impor manual sebagai
 * fallback terakhir. Server hanya mengirim 24 pertama (initialFeed) supaya
 * HTML awal ringan; browser mengambil feed lengkap di latar dan mengganti
 * daftarnya. Bila pengambilan latar gagal, potongan server tetap tampil.
 */
export function useJobFeed(initialFeed: InitialFeed | null): JobFeed {
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<HunterJob[] | null>(
    initialFeed?.jobs ?? null,
  );
  const [skipped, setSkipped] = useState(initialFeed?.skipped ?? 0);
  const [feedState, setFeedState] = useState<'loading' | 'loaded' | 'failed'>(
    initialFeed ? 'loaded' : 'loading',
  );
  const [feedSource, setFeedSource] = useState<'otomatis' | 'manual'>(
    'otomatis',
  );
  const [complete, setComplete] = useState(false);
  const [backgroundFailed, setBackgroundFailed] = useState(false);

  const loadFeed = () => {
    setFeedState('loading');
    fetch(HUNTER_FEED_URL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((parsed: unknown) => {
        const { jobs: feedJobs, skipped: dropped } = parseHunterJobs(parsed);
        if (feedJobs.length === 0) throw new Error();
        setJobs(feedJobs);
        setSkipped(dropped);
        setFeedSource('otomatis');
        setFeedState('loaded');
        setComplete(true);
        setBackgroundFailed(false);
      })
      .catch(() => setFeedState('failed'));
  };

  /**
   * Ambil feed lengkap di latar untuk melengkapi potongan server.
   * Gagal/kosong bukan keadaan diam: backgroundFailed menyala supaya teks
   * "memuat" berhenti, pencarian yang terbatas diakui, dan ada tombol
   * coba lagi. Jumlah tab/sumber server tetap dipakai selama belum lengkap.
   */
  const fetchBackground = () => {
    setBackgroundFailed(false);
    fetch(HUNTER_FEED_URL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((parsed: unknown) => {
        const { jobs: feedJobs, skipped: dropped } = parseHunterJobs(parsed);
        if (feedJobs.length === 0) throw new Error();
        setJobs(feedJobs);
        setSkipped(dropped);
        setComplete(true);
      })
      .catch(() => setBackgroundFailed(true));
  };

  // Sekali saat mount: tanpa initialFeed pemuatan utama, dengan initialFeed
  // pelengkapan di latar.
  useEffect(() => {
    if (!initialFeed) loadFeed();
    else fetchBackground();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const { jobs: parsed, skipped: dropped } = parseHunterJobs(
          JSON.parse(String(reader.result ?? '')),
        );
        if (parsed.length === 0) throw new Error();
        setJobs(parsed);
        setSkipped(dropped);
        setFeedSource('manual');
        setFeedState('loaded');
        setComplete(true);
        setBackgroundFailed(false);
      } catch {
        toast({
          variant: 'destructive',
          title: 'File tidak valid',
          description:
            'Pilih file jobs.json hasil hunter (daftar lowongan), bukan file JSON CV.',
        });
      }
    };
    reader.readAsText(file);
  };

  return {
    jobs,
    skipped,
    feedState,
    feedSource,
    complete,
    backgroundFailed,
    retryBackground: fetchBackground,
    serverCounts: initialFeed
      ? {
          tabCounts: initialFeed.tabCounts,
          sourceCounts: initialFeed.sourceCounts,
        }
      : null,
    loadFeed,
    importFile,
    fileInput,
  };
}
