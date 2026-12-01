import { useMemo } from 'react';
import { matchKeywords, type KeywordMatch } from '@/lib/cv/analysis/keywords';
import type { HunterJob } from '@/lib/cv/hunter';
import type { CV } from '@/lib/cv/model';

/**
 * Skor Job Match nyata per lowongan: deskripsi bila ada, judul bila tidak.
 * Dihitung dari kata kunci teks lowongan vs CV dasar, pakai matchKeywords
 * yang sama dengan Job Match editor.
 */
export function useJobScores(
  jobs: HunterJob[] | null,
  baseDoc: CV | null,
): {
  scores: Map<string, KeywordMatch>;
  bestMatch: { job: HunterJob; result: KeywordMatch; score: number } | null;
} {
  const scores = useMemo(() => {
    const map = new Map<string, KeywordMatch>();
    if (!jobs || !baseDoc) return map;
    for (const job of jobs) {
      const text = job.description?.trim() ? job.description : job.title;
      map.set(job.jobUrl, matchKeywords(baseDoc, text));
    }
    return map;
  }, [jobs, baseDoc]);

  const bestMatch = useMemo(() => {
    if (!jobs) return null;
    let best: { job: HunterJob; result: KeywordMatch; score: number } | null =
      null;
    for (const job of jobs) {
      const result = scores.get(job.jobUrl);
      if (!result) continue;
      const score = result.score;
      if (typeof score !== 'number') continue;
      if (!best || score > best.score) best = { job, result, score };
    }
    return best;
  }, [jobs, scores]);

  return { scores, bestMatch };
}
