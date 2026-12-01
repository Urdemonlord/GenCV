'use client';

import type { RefObject } from 'react';
import { FileText, Upload } from 'lucide-react';
import { btnGhostLight, btnPrimary, btnWhite } from './job-list-styles';
import type { JobMatch, View } from './job-list-types';

/** Skeleton saat feed masih dimuat. */
export function JobLoadingSkeleton() {
  return (
    <div
      aria-busy="true"
      className="mt-6 grid gap-[13px]"
      aria-label="Memuat lowongan"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-2xl border border-white/20 bg-white/10 p-[18px]"
        >
          <div className="h-5 w-2/3 rounded bg-white/20" />
          <div className="mt-3 h-4 w-1/3 rounded bg-white/20" />
          <div className="mt-4 h-9 w-40 rounded bg-white/20" />
        </div>
      ))}
    </div>
  );
}

/** Feed otomatis hunter tidak bisa dijangkau: impor manual sebagai fallback. */
export function JobFeedFailed({
  fileInput,
  importFile,
  loadFeed,
}: {
  fileInput: RefObject<HTMLInputElement | null>;
  importFile: (file: File | undefined) => void;
  loadFeed: () => void;
}) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-white/40 p-10 text-center text-white">
      <FileText className="mx-auto size-10 text-white/70" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-extrabold">
        Feed otomatis hunter tidak bisa dijangkau
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-white/80">
        Sebagai fallback, impor file jobs.json hasil hunter secara manual.
        Daftar ini tidak dikirim ke server mana pun.
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className={btnWhite}
        >
          <Upload aria-hidden="true" />
          Impor jobs.json
        </button>
        <button type="button" onClick={loadFeed} className={btnGhostLight}>
          Coba lagi
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          importFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

/**
 * "Lamaran Saya" adalah panel penjelasan, bukan daftar lamaran: pelacakan
 * lamaran belum termasuk dalam portal ini (mockup pun menandainya
 * placeholder).
 */
export function JobApplicationsPanel({
  onShowSaved,
}: {
  onShowSaved: () => void;
}) {
  return (
    <div className="mt-6 rounded-2xl bg-white p-8 text-center text-muted-foreground">
      <h2 className="text-lg font-bold text-foreground">
        Lamaran Saya belum tersedia
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm">
        Pelacakan lamaran belum termasuk dalam portal ini. Lowongan yang kamu
        simpan ada di Tersimpan.
      </p>
      <button
        type="button"
        onClick={onShowSaved}
        className={`${btnPrimary} mt-5`}
      >
        Lihat Tersimpan
      </button>
    </div>
  );
}

/** Banner ajakan melengkapi CV, tampil di atas grid hasil bila belum ada kecocokan. */
export function JobMatchBanner({ match }: { match: JobMatch }) {
  if (match.baseId === null || (match.baseDoc && match.bestMatch)) return null;
  return (
    <div className="mb-6 rounded-2xl bg-brand-accent p-5 text-primary">
      {!match.baseDoc ? (
        <div className="flex flex-wrap items-center gap-4">
          <p className="flex-1 text-sm font-bold leading-relaxed">
            Lengkapi profil dan CV untuk melihat kecocokan pekerjaan.
          </p>
          <a
            href="/editor?new=1"
            className="rounded-[13px] bg-primary px-4 py-2.5 text-sm font-extrabold text-white"
          >
            Buat CV
          </a>
        </div>
      ) : (
        <p className="text-sm font-bold leading-relaxed">
          Belum ada kata kunci lowongan yang dikenali dari CV dasarmu. Tempel
          deskripsi lengkap di editor untuk skor Job Match penuh.
        </p>
      )}
    </div>
  );
}

/** Tidak ada lowongan yang cocok dengan filter/view saat ini. */
export function JobEmptyResults({
  view,
  hasBaseDoc,
  onShowAll,
  onResetFilters,
}: {
  view: View;
  hasBaseDoc: boolean;
  onShowAll: () => void;
  onResetFilters: () => void;
}) {
  return (
    <div className="mt-6 rounded-2xl bg-white p-[42px_18px] text-center text-muted-foreground">
      <h2 className="text-lg font-bold text-foreground">
        {view === 'saved'
          ? 'Belum ada lowongan tersimpan'
          : view === 'recommended'
            ? 'Belum ada rekomendasi'
            : 'Belum ada lowongan yang cocok.'}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm">
        {view === 'saved'
          ? 'Ketuk ikon bookmark di kartu lowongan untuk menyimpannya di perangkat ini.'
          : view === 'recommended' && !hasBaseDoc
            ? 'Lengkapi profil dan CV untuk melihat kecocokan pekerjaan.'
            : view === 'recommended'
              ? 'Belum ada kata kunci lowongan yang dikenali dari CV dasarmu. Tempel deskripsi lengkap di editor untuk skor Job Match penuh.'
              : 'Coba ubah kata kunci atau hapus beberapa filter.'}
      </p>
      <div className="mt-5 flex justify-center">
        {view === 'saved' ? (
          <button type="button" onClick={onShowAll} className={btnPrimary}>
            Jelajahi lowongan
          </button>
        ) : view === 'recommended' && !hasBaseDoc ? (
          <a href="/editor?new=1" className={btnPrimary}>
            Buat CV
          </a>
        ) : (
          <button type="button" onClick={onResetFilters} className={btnPrimary}>
            {view === 'recommended'
              ? 'Tampilkan semua lowongan'
              : 'Hapus filter'}
          </button>
        )}
      </div>
    </div>
  );
}
