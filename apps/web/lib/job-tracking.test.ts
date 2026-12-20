import { describe, expect, test } from 'vitest';
import {
  isTrackingEntry,
  mergeTracking,
  newestTracking,
  pruneTracking,
} from './job-tracking';

const base = {
  jobUrl: 'https://example.com/job/1',
  status: 'melamar' as const,
  statusUpdatedAt: 100,
  saved: false,
  savedUpdatedAt: 100,
};

describe('mergeTracking', () => {
  test('status terbaru menang, bookmark lama tidak menimpa', () => {
    const merged = mergeTracking(
      [base],
      [
        {
          ...base,
          status: 'dipanggil',
          statusUpdatedAt: 200,
          saved: true,
          savedUpdatedAt: 50,
        },
      ],
    );
    expect(merged[0].status).toBe('dipanggil');
    expect(merged[0].saved).toBe(false);
  });
  test('tombstone status terbaru menghapus status', () => {
    const merged = mergeTracking(
      [base],
      [{ ...base, status: null, statusUpdatedAt: 300 }],
    );
    expect(merged[0].status).toBeNull();
  });
  test('entri hanya di satu sisi tetap ada', () => {
    const merged = mergeTracking(
      [base],
      [{ ...base, jobUrl: 'https://example.com/job/2' }],
    );
    expect(merged).toHaveLength(2);
  });
  test('validasi bentuk entri', () => {
    expect(isTrackingEntry(base)).toBe(true);
    expect(isTrackingEntry({ ...base, status: 'aneh' })).toBe(false);
    expect(isTrackingEntry({ ...base, statusUpdatedAt: -1 })).toBe(false);
  });
});

describe('prune dan cap', () => {
  test('tombstone tua dibuang, yang hidup tetap', () => {
    const now = 100 * 24 * 60 * 60 * 1000;
    const old = {
      ...base,
      status: null,
      statusUpdatedAt: 1,
      savedUpdatedAt: 1,
    };
    const live = { ...base, jobUrl: 'https://example.com/job/2' };
    expect(pruneTracking([old, live], now)).toEqual([live]);
  });
  test('cap mengambil jam ubah terbaru', () => {
    const entries = [1, 3, 2].map((n) => ({
      ...base,
      jobUrl: `https://example.com/job/${n}`,
      statusUpdatedAt: n,
      savedUpdatedAt: 0,
    }));
    expect(newestTracking(entries, 2).map((e) => e.statusUpdatedAt)).toEqual([
      3, 2,
    ]);
  });
});
