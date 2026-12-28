import { describe, expect, it, vi } from 'vitest';
import {
  isChunkLoadError,
  reloadOnceForChunkError,
  safeSessionStorage,
} from './chunk-error';

describe('isChunkLoadError', () => {
  it('mengenali error chunk dari webpack dan dynamic import', () => {
    expect(isChunkLoadError(new Error('Loading chunk 123 failed.'))).toBe(true);
    const named = new Error('x');
    named.name = 'ChunkLoadError';
    expect(isChunkLoadError(named)).toBe(true);
    expect(
      isChunkLoadError(
        'Failed to fetch dynamically imported module: https://x/y.js',
      ),
    ).toBe(true);
  });

  it('error aplikasi biasa bukan error chunk', () => {
    expect(
      isChunkLoadError(
        new TypeError("Cannot read properties of null (reading 'updatedAt')"),
      ),
    ).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError({ message: 'Loading chunk' })).toBe(false);
  });
});

describe('reloadOnceForChunkError', () => {
  it('muat ulang sekali, lalu diam di jendela yang sama', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const reload = vi.fn();
    expect(reloadOnceForChunkError(storage, reload, 100_000)).toBe(true);
    expect(reloadOnceForChunkError(storage, reload, 110_000)).toBe(false);
    expect(reloadOnceForChunkError(storage, reload, 200_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('storage melempar atau tidak ada: tidak muat ulang, tidak loop', () => {
    const reload = vi.fn();
    const throwing = {
      getItem: () => {
        throw new Error('ditolak');
      },
      setItem: () => {
        throw new Error('ditolak');
      },
    };
    expect(reloadOnceForChunkError(throwing, reload)).toBe(false);
    expect(reloadOnceForChunkError(null, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('safeSessionStorage', () => {
  it('akses sessionStorage yang melempar menghasilkan null', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): Storage {
        throw new Error('ditolak');
      },
    });
    try {
      expect(safeSessionStorage()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
