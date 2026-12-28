'use client';

import { useEffect } from 'react';
import {
  isChunkLoadError,
  reloadOnceForChunkError,
  safeSessionStorage,
} from '@/lib/chunk-error';

/**
 * Tab yang dibuka sebelum deploy menunjuk chunk rilis lama. Begitu chunk
 * itu gagal dimuat, muat ulang halaman sekali supaya HTML baru yang dipakai,
 * bukan layar "Application error".
 */
export function ChunkGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (isChunkLoadError(event.error ?? event.message)) {
        reloadOnceForChunkError(safeSessionStorage(), () =>
          window.location.reload(),
        );
      }
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isChunkLoadError(event.reason)) {
        reloadOnceForChunkError(safeSessionStorage(), () =>
          window.location.reload(),
        );
      }
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
