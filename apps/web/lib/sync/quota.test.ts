import { describe, expect, it } from 'vitest';
import { MAX_DOCUMENTS_PER_USER, quotaExceeded } from './server';
import {
  MAX_TRACKING_PER_USER,
  trackingQuotaExceeded,
} from '../job-tracking-server';

describe('quotaExceeded', () => {
  it('allows growth up to the cap', () => {
    expect(quotaExceeded(0, MAX_DOCUMENTS_PER_USER)).toBe(false);
    expect(quotaExceeded(99, 100)).toBe(false);
  });

  it('rejects growth past the cap', () => {
    expect(quotaExceeded(100, 101)).toBe(true);
    expect(quotaExceeded(99, 101)).toBe(true);
  });

  it('lets an over-cap account send a batch that does not grow', () => {
    expect(quotaExceeded(150, 150)).toBe(false);
    expect(quotaExceeded(150, 149)).toBe(false);
  });

  it('still rejects an over-cap account growing further', () => {
    expect(quotaExceeded(150, 151)).toBe(true);
  });
});

describe('trackingQuotaExceeded', () => {
  it('allows growth up to the cap and rejects past it', () => {
    expect(trackingQuotaExceeded(0, MAX_TRACKING_PER_USER)).toBe(false);
    expect(trackingQuotaExceeded(2000, 2001)).toBe(true);
  });

  it('lets an over-cap account update without growing', () => {
    expect(trackingQuotaExceeded(2500, 2500)).toBe(false);
    expect(trackingQuotaExceeded(2500, 2501)).toBe(true);
  });
});
