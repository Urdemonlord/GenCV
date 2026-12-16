'use client';

import Link from 'next/link';
import { Cloud, CloudOff, HardDrive } from 'lucide-react';
import { cn } from '@/lib/cn';
import { relativeTimeLabel } from '@/lib/relative-time';
import { authClient } from '@/lib/sync/auth-client';
import { readLastSync } from '@/lib/sync/local';

/**
 * Status simpan + sinkronisasi yang selalu terlihat di header editor.
 * Menjawab tiga pertanyaan user: CV ini tersimpan di mana, sudah tersinkron
 * belum, dan kapan terakhir. Tanpa masuk, data hanya hidup di browser dan
 * domain ini — itu dikatakan terus terang, bukan disembunyikan.
 */
export function SaveStatus({
  docId,
  ready,
  savedAt,
  saveError,
  now,
  syncConfigured,
}: {
  docId: string;
  ready: boolean;
  savedAt: number | null;
  saveError: boolean;
  now: number;
  syncConfigured: boolean;
}) {
  if (!ready) return null;
  const saved = saveError
    ? 'Gagal menyimpan di perangkat (penyimpanan penuh?)'
    : savedAt
      ? `Tersimpan di perangkat ini · ${relativeTimeLabel(savedAt, now)}`
      : 'Belum tersimpan';
  return (
    <span
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs',
        saveError ? 'text-destructive' : 'text-foreground-soft',
      )}
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1">
        <HardDrive className="size-3.5 shrink-0" aria-hidden="true" />
        {saved}
      </span>
      {syncConfigured && <SyncState docId={docId} now={now} />}
    </span>
  );
}

/** Bagian sinkronisasi; hanya dipasang bila deployment memang mengaktifkannya. */
function SyncState({ docId, now }: { docId: string; now: number }) {
  const { data: session, isPending, error } = authClient.useSession();
  if (isPending) return <span>· memeriksa status masuk…</span>;
  if (error && !session)
    return <span>· status masuk tidak bisa diperiksa</span>;
  if (!session) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
        Belum masuk: CV hanya ada di browser ini.
        <Link
          href={`/masuk?callbackURL=${encodeURIComponent(`/editor?id=${docId}`)}`}
          className="font-bold text-primary underline underline-offset-2"
        >
          Masuk supaya tersinkron
        </Link>
      </span>
    );
  }
  const last = readLastSync(localStorage, session.user.id);
  return (
    <span className="inline-flex items-center gap-1">
      <Cloud className="size-3.5 shrink-0" aria-hidden="true" />
      {!last
        ? 'Sudah masuk, belum pernah sinkron. Sinkronkan dari CV saya.'
        : last.ok
          ? `Tersinkron · terakhir ${relativeTimeLabel(last.at, now)}`
          : `Sinkron terakhir gagal · ${relativeTimeLabel(last.at, now)}. Coba lagi dari CV saya.`}
    </span>
  );
}
