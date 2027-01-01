/**
 * Kelas tombol yang dipakai di beberapa seksi hasil (fallback feed,
 * panel lamaran, state kosong, header hasil). Satu tempat supaya
 * tampilannya tidak hanyut beda-beda tiap komponen.
 */
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 min-h-11 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:opacity-50';
export const btnWhite =
  'inline-flex items-center justify-center gap-2 min-h-11 rounded-[13px] bg-white px-4 py-2.5 text-sm font-extrabold text-primary transition hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 disabled:opacity-50';
export const btnGhostLight =
  'inline-flex items-center justify-center gap-2 min-h-11 rounded-xl px-3 py-2 text-sm font-semibold text-white/90 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2';
