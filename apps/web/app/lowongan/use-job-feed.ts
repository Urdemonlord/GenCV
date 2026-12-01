'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import {
  HUNTER_FEED_URL,
  parseHunterJobs,
  type HunterJob,
  type HunterParseResult,
} from '@/lib/cv/hunter';
import type { JobFeed } from './job-list-types';

/**
 * Feed lowongan: otomatis dari hunter harian, impor manual sebagai
 * fallback terakhir. Server sudah memuatnya (initialFeed); browser hanya
 * mengambil sendiri bila server gagal.
 */
export function useJobFeed(initialFeed: HunterParseResult | null): JobFeed {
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
      })
      .catch(() => setFeedState('failed'));
  };

  // Sekali saat mount: initialFeed tidak berubah selama halaman terbuka.
  useEffect(() => {
    if (!initialFeed) loadFeed();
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
    loadFeed,
    importFile,
    fileInput,
  };
}
