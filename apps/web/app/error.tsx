'use client';

import { useEffect } from 'react';
import {
  isChunkLoadError,
  reloadOnceForChunkError,
  safeSessionStorage,
} from '@/lib/chunk-error';

/**
 * Pengganti layar bawaan Next "Application error". Error chunk sesudah
 * deploy dimuat ulang sekali otomatis. Error lain tampil jujur dengan
 * tombol coba lagi, data CV di perangkat tidak ikut hilang.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (isChunkLoadError(error)) {
      reloadOnceForChunkError(safeSessionStorage(), () =>
        window.location.reload(),
      );
    }
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-4 py-16">
      <h1 className="text-2xl font-extrabold">Halaman ini gagal dibuka</h1>
      <p className="text-muted-foreground">
        Ada yang salah saat halaman dimuat. CV dan data yang tersimpan di
        perangkat ini tidak hilang. Muat ulang halamannya, biasanya langsung
        beres.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-full bg-primary px-5 font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Muat ulang
        </button>
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-full border border-primary px-5 font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Coba lagi
        </button>
      </div>
    </main>
  );
}
