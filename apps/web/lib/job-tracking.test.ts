import { describe, expect, test } from 'vitest';
import { isTrackingEntry, mergeTracking } from './job-tracking';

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
