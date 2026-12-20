'use client';

import { useEffect, useState } from 'react';
import { matchKeywords } from '@/lib/cv/analysis/keywords';
import { listDocuments, loadDocument } from '@/lib/cv/storage';

/**
 * Kecocokan CV terbaru di perangkat ini dengan lowongan ini.
 * Skor nyata dari matchKeywords. Tanpa CV, ajakan membuat CV.
 */
export function DetailMatch({ description }: { description: string }) {
  // undefined: belum dibaca. 'none': tidak ada CV. null: CV ada, skor kosong.
  const [score, setScore] = useState<number | null | 'none' | undefined>(
    undefined,
  );

  useEffect(() => {
    const newest = listDocuments()[0];
    if (!newest) {
      setScore('none');
      return;
    }
    const doc = loadDocument(newest.id);
    setScore(doc ? matchKeywords(doc, description).score : 'none');
  }, [description]);

  if (score === undefined) {
    return (
      <p className="text-sm font-semibold text-foreground-soft">
        Memuat kecocokan CV kamu.
      </p>
    );
  }
  if (score === 'none') {
    return (
      <p className="text-sm font-semibold text-foreground-soft">
        Buat CV dulu untuk melihat kecocokanmu dengan lowongan ini.{' '}
        <a href="/editor?new=1" className="font-black text-primary underline">
          Buat CV
        </a>
      </p>
    );
  }
  if (score === null) {
    return (
      <p className="text-sm font-semibold text-foreground-soft">
        Belum ada kata kunci lowongan ini yang cocok dengan CV terbarumu.
      </p>
    );
  }
  return (
    <p className="text-sm font-black text-primary">
      CV terbarumu {score}% nyambung dengan lowongan ini.
    </p>
  );
}
