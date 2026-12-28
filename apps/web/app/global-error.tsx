'use client';

/**
 * Error di layout akar sendiri. Sengaja tanpa gaya dari aplikasi: kalau
 * layout yang rusak, halaman ini tetap harus tampil.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          margin: 0,
          padding: '4rem 1rem',
        }}
      >
        <h1 style={{ fontSize: '1.5rem' }}>Halaman ini gagal dibuka</h1>
        <p>
          Ada yang salah saat halaman dimuat. CV dan data yang tersimpan di
          perangkat ini tidak hilang.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            minHeight: 44,
            padding: '0 1.25rem',
            borderRadius: 999,
            border: 0,
            background: '#0035AD',
            color: '#fff',
            fontWeight: 800,
          }}
        >
          Muat ulang
        </button>{' '}
        <button
          type="button"
          onClick={reset}
          style={{
            minHeight: 44,
            padding: '0 1.25rem',
            borderRadius: 999,
            border: '1px solid #0035AD',
            background: 'transparent',
            color: '#0035AD',
            fontWeight: 800,
          }}
        >
          Coba lagi
        </button>
      </body>
    </html>
  );
}
