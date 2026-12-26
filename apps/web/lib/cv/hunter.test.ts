import { describe, expect, it } from 'vitest';
import {
  HUNTER_FEED_URL,
  HUNTER_PORTALS,
  cvTitleForJob,
  extractSalary,
  jobSlug,
  parseHunterJobs,
  salaryLabel,
} from './hunter';

const job = (overrides: Record<string, unknown> = {}) => ({
  site: 'linkedin',
  title: 'Golang Developer',
  company: 'Contoh Corp',
  location: 'Remote',
  date_posted: '2026-11-02',
  job_url: 'https://example.com/jobs/1',
  ...overrides,
});

describe('parseHunterJobs', () => {
  it('keeps valid jobs and drops entries without title, company, or link', () => {
    const { jobs, skipped } = parseHunterJobs([
      job(),
      job({ title: '' }),
      job({ job_url: '' }),
      job({ job_url: 'javascript:alert(1)' }),
      job({ job_url: 'data:text/html,halo' }),
      'not-an-object',
    ]);
    expect(jobs).toHaveLength(1);
    expect(skipped).toBe(5);
    expect(jobs[0].title).toBe('Golang Developer');
    expect(jobs[0].datePosted).toBe('2026-11-02');
  });

  it('menerima skema huruf besar dan menolak URL tanpa host', () => {
    const { jobs, skipped } = parseHunterJobs([
      job({ job_url: 'HTTPS://example.com/jobs/2' }),
      job({ job_url: 'https://' }),
      job({ job_url: 'https://:443/x' }),
    ]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].jobUrl).toBe('HTTPS://example.com/jobs/2');
    expect(skipped).toBe(2);
  });

  it('de-duplicates by job URL, keeping the first listing', () => {
    const { jobs } = parseHunterJobs([job(), job({ site: 'indeed' })]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].site).toBe('linkedin');
  });

  it('keeps a description when the feed already carries one, capped', () => {
    const { jobs } = parseHunterJobs([
      job({ description: 'x'.repeat(60_000) }),
    ]);
    expect(jobs[0].description).toHaveLength(50_000);
  });

  it('keeps a company logo from the feed, in either key spelling', () => {
    const { jobs } = parseHunterJobs([
      job({ company_logo: 'https://example.com/logo.png' }),
      job({
        job_url: 'https://example.com/jobs/2',
        companyLogo: 'https://example.com/logo2.png',
      }),
    ]);
    expect(jobs[0].companyLogo).toBe('https://example.com/logo.png');
    expect(jobs[1].companyLogo).toBe('https://example.com/logo2.png');
  });

  it('drops a company logo that is not an absolute http(s) URL', () => {
    const { jobs } = parseHunterJobs([
      job({ company_logo: 'javascript:alert(1)' }),
      job({ job_url: 'https://example.com/jobs/2', company_logo: '/logo.png' }),
      job({ job_url: 'https://example.com/jobs/3' }),
    ]);
    expect(jobs.map((entry) => entry.companyLogo)).toEqual(['', '', '']);
  });

  it('keeps last_checked when valid, in either key spelling', () => {
    const { jobs } = parseHunterJobs([
      job({ last_checked: '2026-12-18' }),
      job({ job_url: 'https://example.com/jobs/2', lastChecked: '2026-12-17' }),
    ]);
    expect(jobs.map((entry) => entry.lastChecked)).toEqual([
      '2026-12-18',
      '2026-12-17',
    ]);
  });

  it('drops a missing or invalid last_checked to empty, never inventing freshness', () => {
    const { jobs } = parseHunterJobs([
      job(),
      job({
        job_url: 'https://example.com/jobs/2',
        last_checked: '18/12/2026',
      }),
      job({
        job_url: 'https://example.com/jobs/3',
        last_checked: '2026-13-40',
      }),
      job({ job_url: 'https://example.com/jobs/4', last_checked: 20261218 }),
      job({
        job_url: 'https://example.com/jobs/5',
        last_checked: '2026-02-31',
      }),
      job({
        job_url: 'https://example.com/jobs/6',
        last_checked: '2999-01-01',
      }),
    ]);
    expect(jobs.map((entry) => entry.lastChecked)).toEqual([
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  it('rejects a non-array feed without throwing', () => {
    expect(parseHunterJobs({})).toEqual({ jobs: [], skipped: 0 });
  });

  it('builds a per-company CV title', () => {
    const { jobs } = parseHunterJobs([job()]);
    expect(cvTitleForJob(jobs[0])).toBe(
      'CV Golang Developer \u2013 Contoh Corp',
    );
  });
});

describe('HUNTER_FEED_URL', () => {
  it('points at the public hunter feed repo', () => {
    expect(HUNTER_FEED_URL).toBe(
      'https://raw.githubusercontent.com/Urdemonlord/gencv-hunter-feed/main/jobs.json',
    );
  });
});

describe('HUNTER_PORTALS', () => {
  it('marks exactly the daily cron boards as active and JobStreet/Glints as unavailable', () => {
    const active = HUNTER_PORTALS.filter(
      (portal) => portal.status === 'aktif',
    ).map((portal) => portal.name);
    expect(active).toEqual([
      'LinkedIn',
      'Indeed',
      'Glassdoor',
      'ZipRecruiter',
      'Bayt',
      'Naukri',
      'BDJobs',
      'HelloWork',
      'Google Jobs',
    ]);
    for (const name of ['JobStreet', 'Glints']) {
      expect(
        HUNTER_PORTALS.find((portal) => portal.name === name)?.status,
      ).toBe('belum');
    }
  });
});

describe('gaji dan slug lowongan', () => {
  it('mengambil gaji terstruktur dari feed', () => {
    const { jobs } = parseHunterJobs([
      job({
        currency: 'USD',
        interval: 'month',
        min_amount: 2000,
        max_amount: 3000,
      }),
    ]);
    expect(jobs[0].salary).toEqual({
      currency: 'USD',
      interval: 'month',
      minAmount: 2000,
      maxAmount: 3000,
    });
    expect(salaryLabel(jobs[0].salary)).toContain('USD');
  });

  it('mengekstrak gaji eksplisit dari deskripsi', () => {
    expect(extractSalary('Gaji Rp8.000.000 per bulan.')).toEqual({
      currency: 'IDR',
      interval: 'month',
      minAmount: null,
      maxAmount: 8_000_000,
    });
    expect(extractSalary('Salary USD 2,000-3,000/month.')).toEqual({
      currency: 'USD',
      interval: 'month',
      minAmount: 2000,
      maxAmount: 3000,
    });
  });

  it('menolak anggaran belajar dan pola tanpa periode', () => {
    expect(
      extractSalary('Personal learning budget of USD 2,000 per year.'),
    ).toBeNull();
    expect(extractSalary('Budget USD 5,000 untuk proyek.')).toBeNull();
    expect(extractSalary('Gaji menarik sesuai pengalaman.')).toBeNull();
    expect(
      extractSalary('USD 2,000 per year learning budget untuk tim.'),
    ).toBeNull();
    expect(
      extractSalary(
        'Learning budget USD 2,000 per year. Gaji Rp8.000.000 per bulan.',
      )?.maxAmount,
    ).toBe(8_000_000);
  });

  it('gaji terstruktur tidak valid dibuang, min dan max diurutkan', () => {
    const { jobs } = parseHunterJobs([
      job({
        currency: 'IDR',
        interval: 'month',
        min_amount: 8_000_000,
        max_amount: 6_000_000,
      }),
      job({
        job_url: 'https://example.com/jobs/2',
        currency: 'IDR',
        interval: 'month',
        min_amount: -5,
        max_amount: Number.NaN,
      }),
    ]);
    expect(jobs[0].salary).toEqual({
      currency: 'IDR',
      interval: 'month',
      minAmount: 6_000_000,
      maxAmount: 8_000_000,
    });
    expect(jobs[1].salary).toBeNull();
  });

  it('slug stabil per sumber', () => {
    expect(
      jobSlug({
        site: 'linkedin',
        jobUrl: 'https://www.linkedin.com/jobs/view/4503391565/',
      }),
    ).toBe('linkedin-4503391565');
    expect(
      jobSlug({
        site: 'jobstreet',
        jobUrl: 'https://id.jobstreet.com/id/job/96565269',
      }),
    ).toBe('jobstreet-96565269');
    expect(
      jobSlug({
        site: 'glints',
        jobUrl:
          'https://glints.com/id/opportunities/jobs/abc/123e4567-e89b-12d3-a456-426614174000',
      }),
    ).toBe('glints-123e4567-e89b-12d3-a456-426614174000');
  });
});
