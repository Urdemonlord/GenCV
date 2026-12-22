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
  /**
   * Penjaga urutan: tiap pemuatan baru (latar, manual, impor file) menaikkan
   * generasi. Hasil fetch lama yang datang belakangan tidak boleh menimpa
   * daftar yang lebih baru, misalnya impor manual user.
   */
  const generation = useRef(0);

  const loadFeed = () => {
    const gen = ++generation.current;
    setFeedState('loading');
    fetch(HUNTER_FEED_URL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((parsed: unknown) => {
        if (gen !== generation.current) return;
        const { jobs: feedJobs, skipped: dropped } = parseHunterJobs(parsed);
        if (feedJobs.length === 0) throw new Error();
        setJobs(feedJobs);
        setSkipped(dropped);
        setFeedSource('otomatis');
        setFeedState('loaded');
        setComplete(true);
        setBackgroundFailed(false);
      })
      .catch(() => {
        if (gen === generation.current) setFeedState('failed');
      });
  };

  /**
   * Ambil feed lengkap di latar untuk melengkapi potongan server.
   * Gagal/kosong bukan keadaan diam: backgroundFailed menyala supaya teks
   * "memuat" berhenti, pencarian yang terbatas diakui, dan ada tombol
   * coba lagi. Jumlah tab/sumber server tetap dipakai selama belum lengkap.
   */
  const fetchBackground = () => {
    const gen = ++generation.current;
    setBackgroundFailed(false);
    fetch(HUNTER_FEED_URL, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((parsed: unknown) => {
        if (gen !== generation.current) return;
        const { jobs: feedJobs, skipped: dropped } = parseHunterJobs(parsed);
        if (feedJobs.length === 0) throw new Error();
        setJobs(feedJobs);
        setSkipped(dropped);
        setComplete(true);
      })
      .catch(() => {
        if (gen === generation.current) setBackgroundFailed(true);
      });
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
        // Impor manual adalah pemuatan terbaru: fetch latar yang masih
        // berjalan tidak boleh menimpanya saat selesai.
        generation.current += 1;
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
          stats: initialFeed.stats,
        }
      : null,
    loadFeed,
    importFile,
    fileInput,
  };
}
