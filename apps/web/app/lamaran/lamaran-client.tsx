'use client';

import { useCallback, useEffect, useState } from 'react';
import type { LamaranEntry, LamaranStatus } from '@/lib/lamaran';

const STATUS_LABEL: Record<LamaranStatus, string> = {
  antre: 'Antre, menunggu persetujuan',
  siap: 'Siap, agent submit berikutnya',
  terkirim: 'Terkirim',
  dibalas: 'Dibalas',
  interview: 'Interview',
  ditolak: 'Ditolak',
  dilewati: 'Dilewati',
};

const TRACKING: LamaranStatus[] = [
  'terkirim',
  'dibalas',
  'interview',
  'ditolak',
];

export function LamaranClient() {
  const [entries, setEntries] = useState<LamaranEntry[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/lamaran', { cache: 'no-store' });
    if (response.status === 404) {
      setDenied(true);
      return;
    }
    if (!response.ok) {
      setError('Antrean gagal dimuat. Coba muat ulang.');
      return;
    }
    const data = (await response.json()) as { entries: LamaranEntry[] };
    setEntries(data.entries);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(entry: LamaranEntry, status: LamaranStatus) {
    setBusy(entry.jobUrl);
    setError('');
    try {
      const response = await fetch('/api/lamaran', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobUrl: entry.jobUrl, status }),
      });
      if (!response.ok) throw new Error('gagal');
      await load();
    } catch {
      setError('Status gagal diubah. Coba lagi.');
    } finally {
      setBusy(null);
    }
  }

  if (denied) {
    return (
      <p className="text-sm">
        Halaman ini khusus akun pemilik. Masuk dengan akun pemilik dulu, lalu
        buka lagi halaman ini.
      </p>
    );
  }
  if (entries === null) {
    return <p className="text-sm">{error || 'Memuat antrean.'}</p>;
  }

  const queue = entries.filter(
    (e) => e.status === 'antre' || e.status === 'siap',
  );
  const tracking = entries.filter((e) => TRACKING.includes(e.status));
  const skipped = entries.filter((e) => e.status === 'dilewati');

  function card(entry: LamaranEntry) {
    return (
      <article
        key={entry.jobUrl}
        className="rounded-2xl border border-line bg-white p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold text-ink">{entry.title}</h3>
            <p className="text-sm text-muted">
              {entry.company}
              {entry.location ? `, ${entry.location}` : ''}
            </p>
          </div>
          <span className="rounded-full bg-blue-soft px-3 py-1 text-sm font-semibold text-primary">
            Skor {entry.score}
          </span>
        </div>
        <p className="mt-2 text-sm font-medium">{STATUS_LABEL[entry.status]}</p>
        {entry.domicileNote ? (
          <p className="mt-1 text-sm text-muted">
            Domisili: {entry.domicileNote}
          </p>
        ) : null}
        {entry.reasons.length > 0 ? (
          <p className="mt-1 text-sm text-muted">{entry.reasons.join(', ')}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={entry.jobUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-11 rounded-full border border-line px-4 py-2 text-sm font-medium"
          >
            Buka lowongan
          </a>
          {entry.status === 'antre' ? (
            <>
              <button
                type="button"
                disabled={busy === entry.jobUrl}
                onClick={() => void setStatus(entry, 'siap')}
                className="min-h-11 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Setujui, siap submit
              </button>
              <button
                type="button"
                disabled={busy === entry.jobUrl}
                onClick={() => void setStatus(entry, 'dilewati')}
                className="min-h-11 rounded-full border border-line px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                Lewati
              </button>
            </>
          ) : null}
          {entry.status === 'siap' ? (
            <button
              type="button"
              disabled={busy === entry.jobUrl}
              onClick={() => void setStatus(entry, 'antre')}
              className="min-h-11 rounded-full border border-line px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Batalkan persetujuan
            </button>
          ) : null}
          {TRACKING.includes(entry.status) ? (
            <>
              {TRACKING.filter((s) => s !== entry.status).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={busy === entry.jobUrl}
                  onClick={() => void setStatus(entry, status)}
                  className="min-h-11 rounded-full border border-line px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  Tandai {STATUS_LABEL[status].toLowerCase()}
                </button>
              ))}
            </>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <div>
      {error ? <p className="mb-4 text-sm">{error}</p> : null}
      <section>
        <h2 className="text-xl font-bold text-ink">Antrean ({queue.length})</h2>
        <p className="mt-1 text-sm text-muted">
          Setujui hanya menandai siap submit. Agent yang mengirim lamaran ke
          perusahaan sesudahnya, lalu status berubah jadi terkirim.
        </p>
        <div className="mt-4 grid gap-3">
          {queue.length > 0 ? (
            queue.map(card)
          ) : (
            <p className="text-sm">Antrean kosong.</p>
          )}
        </div>
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-bold text-ink">
          Tracking ({tracking.length})
        </h2>
        <div className="mt-4 grid gap-3">
          {tracking.length > 0 ? (
            tracking.map(card)
          ) : (
            <p className="text-sm">Belum ada lamaran terkirim.</p>
          )}
        </div>
      </section>
      {skipped.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-xl font-bold text-ink">
            Dilewati ({skipped.length})
          </h2>
          <div className="mt-4 grid gap-3">{skipped.map(card)}</div>
        </section>
      ) : null}
    </div>
  );
}
