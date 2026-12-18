import { describe, expect, it } from 'vitest';
import { formatCheckedDate } from './job-card';

describe('formatCheckedDate', () => {
  it('formats YYYY-MM-DD with Indonesian short month, no timezone shift', () => {
    expect(formatCheckedDate('2026-12-18')).toBe('18 Des 2026');
    expect(formatCheckedDate('2026-01-01')).toBe('1 Jan 2026');
    expect(formatCheckedDate('2026-05-09')).toBe('9 Mei 2026');
    expect(formatCheckedDate('2026-08-17')).toBe('17 Agu 2026');
    expect(formatCheckedDate('2026-10-31')).toBe('31 Okt 2026');
  });

  it('returns null for empty or invalid values so the line is hidden', () => {
    expect(formatCheckedDate('')).toBeNull();
    expect(formatCheckedDate('18/12/2026')).toBeNull();
    expect(formatCheckedDate('2026-13-01')).toBeNull();
    expect(formatCheckedDate('2026-12-32')).toBeNull();
    expect(formatCheckedDate('2026-12-18T00:00:00Z')).toBeNull();
  });

  it('rejects impossible calendar dates and future dates', () => {
    expect(formatCheckedDate('2026-02-31')).toBeNull();
    expect(formatCheckedDate('2026-04-31')).toBeNull();
    expect(formatCheckedDate('2025-02-29')).toBeNull();
    expect(formatCheckedDate('2024-02-29')).toBe('29 Feb 2024');
    expect(formatCheckedDate('2999-01-01')).toBeNull();
  });
});
