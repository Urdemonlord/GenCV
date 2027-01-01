'use client';

import Link from 'next/link';
import { BadgeCheck, ExternalLink, Lock, Wallet } from 'lucide-react';
import type { FeedStats } from './job-filters';
import type { JobListVariant } from './job-list-types';

/**
 * Kepercayaan di /lowongan. Angka dihitung dari feed yang benar-benar
 * dimuat (server untuk seluruh feed, browser setelah feed lengkap tiba),
 * bukan angka tetap. Tanpa testimoni. Klaim dicek Rabu dan Minggu sesuai
 * jadwal cek feed, tanggal cek per lowongan tampil di kartu bila ada.
 */
export function JobTrust({
  stats,
  variant,
}: {
  /** Null selama feed belum termuat, angka lalu tidak ditampilkan. */
  stats: FeedStats | null;
  variant: JobListVariant;
}) {
  const fmt = (n: number) => n.toLocaleString('id-ID');
  const numbers = stats
    ? [
        { value: fmt(stats.total), label: 'lowongan di daftar ini' },
        variant === 'remote'
          ? { value: fmt(stats.remote), label: 'remote' }
          : { value: fmt(stats.onsite), label: 'onsite' },
        { value: fmt(stats.withSalary), label: 'mencantumkan gaji' },
        { value: fmt(stats.sources), label: 'sumber lowongan' },
      ]
    : [];
  return (
    <section
      aria-labelledby="kepercayaan-judul"
      className="bg-white text-foreground"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 lg:py-8">
        <h2
          id="kepercayaan-judul"
          className="text-lg font-black tracking-[-0.01em] sm:text-xl"
        >
          Kenapa daftar ini bisa dipercaya
        </h2>
        {numbers.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {numbers.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-surface px-4 py-3"
              >
                <p className="text-2xl font-black text-primary">{item.value}</p>
                <p className="mt-0.5 text-xs font-bold text-foreground-soft">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        )}
        <ul className="mt-4 grid gap-3 text-sm font-medium leading-[1.55] text-foreground-soft md:grid-cols-2 xl:grid-cols-4">
          <li className="flex gap-2.5">
            <BadgeCheck
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <strong className="font-black text-foreground">
                Dicek masih buka tiap Rabu dan Minggu.
              </strong>{' '}
              Tanggal cek terakhir tampil di kartu lowongan bila ada.
            </span>
          </li>
          <li className="flex gap-2.5">
            <ExternalLink
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <strong className="font-black text-foreground">
                Sumber asli ditautkan.
              </strong>{' '}
              Nama sumber di kartu dan tombol lamar di detail membuka iklan
              aslinya. Lamar tetap di sumber itu.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Wallet
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <strong className="font-black text-foreground">
                Gaji apa adanya.
              </strong>{' '}
              Gaji hanya tampil bila dicantumkan perusahaan. Bila tidak ada,
              kartu menulis gaji tidak dicantumkan perusahaan.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Lock
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <strong className="font-black text-foreground">
                Data CV milik kamu.
              </strong>{' '}
              CV tersimpan di perangkatmu. Rinciannya ada di{' '}
              <Link
                href="/privasi"
                className="-my-3 inline-flex min-h-11 items-center px-1 font-bold text-primary underline-offset-4 hover:underline"
              >
                kebijakan privasi
              </Link>
              .
            </span>
          </li>
        </ul>
        <p className="mt-3 text-xs font-semibold text-muted-foreground">
          Angka di atas dihitung dari feed yang sedang dimuat, jadi berubah
          mengikuti feed. Bukan angka tetap dan bukan testimoni.
        </p>
      </div>
    </section>
  );
}
