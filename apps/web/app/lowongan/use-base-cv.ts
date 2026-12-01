'use client';

import { useEffect, useState } from 'react';
import type { CV } from '@/lib/cv/model';
import { listDocuments, loadDocument, type CvSummary } from '@/lib/cv/storage';

/**
 * CV dasar untuk Job Match. Default-nya adalah CV terbaru (yang terakhir
 * diisi/diubah user), bukan CV kosong — supaya "Buat CV & Lamar" langsung
 * membawa data user dan pratinjau tidak tampil kosong. "CV kosong" tetap
 * bisa dipilih eksplisit (baseId '').
 */
export function useBaseCv(): {
  bases: CvSummary[];
  baseId: string | null;
  setBaseId: (id: string) => void;
  baseDoc: CV | null;
} {
  // null = belum dipilih: begitu daftar CV terbaca, default-nya adalah CV
  // terbaru (yang terakhir diisi/diubah user), bukan CV kosong.
  const [baseId, setBaseId] = useState<string | null>(null);
  // localStorage only exists in the browser: reading it during render would
  // break the static prerender of this page, the same reason CvList reads
  // its list inside an effect.
  const [bases, setBases] = useState<CvSummary[]>([]);
  const [baseDoc, setBaseDoc] = useState<CV | null>(null);

  useEffect(() => {
    const docs = listDocuments();
    setBases(docs);
    setBaseId((prev) => prev ?? (docs[0]?.id ?? ''));
  }, []);

  useEffect(() => {
    setBaseDoc(baseId ? loadDocument(baseId) : null);
  }, [baseId]);

  return { bases, baseId, setBaseId, baseDoc };
}
