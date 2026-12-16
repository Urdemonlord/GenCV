'use client';

import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { authClient } from '@/lib/sync/auth-client';
import { runSyncRound } from '@/lib/sync/client';
import { emptyCV } from '@/lib/cv/model';
import {
  createDocument,
  duplicateDocument,
  loadDocument,
  saveDocument,
} from '@/lib/cv/storage';
import { cvTitleForJob, type HunterJob } from '@/lib/cv/hunter';
import type { JobListVariant } from './job-list-types';

/**
 * "Buat CV & Lamar" (membuat CV dari lowongan, bukan mengirim lamaran —
 * Ayo Kerja tidak mengirim lamaran). Membuat CV baru wajib login kalau
 * login tersedia di deployment ini; pemeriksaan sesi yang gagal total
 * (server tidak terjangkau) tidak mengunci user.
 */
export function useCreateCv({
  syncConfigured,
  baseId,
  variant = 'all',
}: {
  syncConfigured: boolean;
  baseId: string | null;
  variant?: JobListVariant;
}): (job: HunterJob) => Promise<void> {
  const router = useRouter();
  const { toast } = useToast();
  const {
    data: session,
    isPending: sessionPending,
    error: sessionError,
  } = authClient.useSession();

  const createCv = async (job: HunterJob) => {
    if (syncConfigured && sessionPending) {
      toast({
        title: 'Memeriksa status masuk…',
        description: 'Tunggu sebentar lalu coba lagi.',
      });
      return;
    }
    if (syncConfigured && !sessionError && !session) {
      // Kembali ke halaman asal setelah masuk, konteks remote tidak hilang.
      router.push(
        `/masuk?callbackURL=${encodeURIComponent(variant === 'remote' ? '/lowongan/remote' : '/lowongan')}`,
      );
      return;
    }
    try {
      let id: string;
      if (baseId) {
        const copyId = duplicateDocument(baseId);
        if (!copyId) throw new Error();
        const copy = loadDocument(copyId);
        if (!copy) throw new Error();
        // duplicateDocument clears the previous ad; set this job's title and ad.
        saveDocument(copyId, {
          ...copy,
          title: cvTitleForJob(job),
          jobDescription: job.description,
        });
        id = copyId;
      } else {
        const cv = emptyCV();
        cv.title = cvTitleForJob(job);
        cv.jobDescription = job.description;
        id = createDocument(cv);
      }
      // Langsung sinkronkan ke akun supaya CV baru ini ada di profil, bukan
      // hanya di perangkat ini. Gagal sinkron tidak membatalkan pembuatan:
      // salinan lokal tetap ada dan panel dashboard bisa mencoba lagi.
      if (syncConfigured && session) {
        try {
          await runSyncRound(fetch, session.user.id);
        } catch {
          // Best-effort: kegagalan sinkron dilaporkan lewat panel dashboard.
        }
      }
      // Lowongan feed tidak membawa deskripsi, dan Job Match hanya bisa
      // menghitung skor dari deskripsi: kalau deskripsi kosong, beri tahu
      // editor agar menampilkan panduan tempel deskripsi, bukan diam-diam
      // membiarkan Job Match tampil kosong.
      const needsDescription = !job.description?.trim();
      const target = `/editor?id=${encodeURIComponent(id)}${needsDescription ? `&fromJob=1&jobTitle=${encodeURIComponent(job.title)}&jobUrl=${encodeURIComponent(job.jobUrl)}` : ''}`;
      router.push(target);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Gagal membuat CV',
        description: 'Penyimpanan perangkat mungkin penuh.',
      });
    }
  };

  return createCv;
}
