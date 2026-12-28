import { describe, expect, it } from 'vitest';
import type { KeywordMatch } from '@/lib/cv/analysis/keywords';
import type { HunterJob } from '@/lib/cv/hunter';
import {
  countFeedStats,
  countSources,
  countTabs,
  experienceBand,
  filterAndSortJobs,
  noDegreeText,
  noExperienceText,
  postedTime,
  remoteScope,
  tabMatches,
  type JobFilterInput,
} from './job-filters';

/**
 * Aturan filter/sort portal lowongan (finding Pakem 007: logika ini dulu
 * terkubur di dalam JobList 744 baris, sekarang murni dan bisa dites
 * tanpa me-render halaman).
 */

function job(overrides: Partial<HunterJob> = {}): HunterJob {
  return {
    site: 'linkedin',
    title: 'Software Engineer',
    company: 'Acme',
    companyLogo: '',
    location: 'Jakarta, Indonesia',
    datePosted: '2026-11-02',
    lastChecked: '',
    jobType: 'Full-time',
    isRemote: false,
    jobUrl: 'https://example.com/jobs/1',
    description: '',
    flagDemoLike: false,
    salary: null,
    ...overrides,
  };
}

function match(score: number | null): KeywordMatch {
  return { keywords: [], matched: [], missing: [], score };
}

const BASE_INPUT: JobFilterInput = {
  view: 'all',
  saved: new Set(),
  query: '',
  locationFilter: '',
  typeFilter: '',
  experienceFilter: '',
  sourceFilter: '',
  tab: 'all',
  sort: 'relevant',
};

function scoresFor(
  entries: [string, number | null][],
): Map<string, KeywordMatch> {
  return new Map(entries.map(([url, score]) => [url, match(score)]));
}

describe('experienceBand', () => {
  it('senior menang atas pola lain', () => {
    expect(experienceBand(job({ title: 'Senior Engineer 2-4 tahun' }))).toBe(
      'senior',
    );
  });
  it('fresh graduate dan junior adalah entry', () => {
    expect(experienceBand(job({ description: 'fresh graduate welcome' }))).toBe(
      'entry',
    );
    expect(experienceBand(job({ description: 'junior developer' }))).toBe(
      'entry',
    );
  });
  it('rentang tahun dipetakan dari batas atas', () => {
    expect(experienceBand(job({ description: 'pengalaman 1-3 tahun' }))).toBe(
      '1-3',
    );
    expect(experienceBand(job({ description: 'pengalaman 2-4 tahun' }))).toBe(
      '2-5',
    );
    expect(experienceBand(job({ description: 'pengalaman 5-8 tahun' }))).toBe(
      'senior',
    );
  });
  it('X+ tahun dipetakan dari angkanya', () => {
    expect(experienceBand(job({ description: '3+ years experience' }))).toBe(
      '1-3',
    );
    expect(experienceBand(job({ description: '6+ tahun pengalaman' }))).toBe(
      'senior',
    );
  });
  it('tanpa pola mengembalikan null', () => {
    expect(
      experienceBand(job({ title: 'Engineer', description: 'kerja bagus' })),
    ).toBeNull();
  });
});

describe('tabMatches', () => {
  it('all selalu lolos', () => {
    expect(tabMatches(job(), 'all')).toBe(true);
  });
  it('remote lolos dari isRemote atau lokasi', () => {
    expect(tabMatches(job({ isRemote: true }), 'remote')).toBe(true);
    expect(tabMatches(job({ location: 'Remote, Indonesia' }), 'remote')).toBe(
      true,
    );
    expect(tabMatches(job(), 'remote')).toBe(false);
  });
  it('tipe dicocokkan dari teks jobType bebas', () => {
    expect(
      tabMatches(job({ jobType: 'parttime, contract' }), 'part-time'),
    ).toBe(true);
    expect(
      tabMatches(job({ jobType: 'parttime, contract' }), 'full-time'),
    ).toBe(false);
    expect(tabMatches(job({ jobType: 'internship' }), 'internship')).toBe(true);
  });
});

describe('postedTime', () => {
  it('tanggal ISO jadi timestamp, yang tak terurai jadi 0 (paling lama)', () => {
    expect(postedTime(job({ datePosted: '2026-11-02' }))).toBe(
      Date.parse('2026-11-02'),
    );
    expect(postedTime(job({ datePosted: 'bukan-tanggal' }))).toBe(0);
    expect(postedTime(job({ datePosted: '' }))).toBe(0);
  });
});

describe('countTabs dan countSources', () => {
  it('menghitung dari feed yang nyata', () => {
    const jobs = [
      job({ jobUrl: 'https://example.com/jobs/1', isRemote: true }),
      job({
        jobUrl: 'https://example.com/jobs/2',
        jobType: 'Internship',
        site: 'glints',
      }),
      job({ jobUrl: 'https://example.com/jobs/3', site: 'glints' }),
    ];
    expect(countTabs(jobs)).toEqual({
      all: 3,
      remote: 1,
      'full-time': 2,
      'part-time': 0,
      internship: 1,
    });
    expect(countSources(jobs)).toEqual([
      ['Glints', 2],
      ['LinkedIn', 1],
    ]);
  });
});

describe('filterAndSortJobs', () => {
  const jobs = [
    job({
      jobUrl: 'https://example.com/jobs/1',
      title: 'Backend Engineer',
      datePosted: '2026-11-01',
    }),
    job({
      jobUrl: 'https://example.com/jobs/2',
      title: 'Frontend Engineer',
      company: 'Beta',
      location: 'Remote',
      isRemote: true,
      datePosted: '2026-11-03',
      description: 'senior frontend',
    }),
    job({
      jobUrl: 'https://example.com/jobs/3',
      title: 'Data Analyst Intern',
      jobType: 'Internship',
      site: 'glints',
      datePosted: '2026-10-30',
    }),
  ];
  const scores = scoresFor([
    ['https://example.com/jobs/1', 80],
    ['https://example.com/jobs/2', 40],
    ['https://example.com/jobs/3', null],
  ]);

  it('view applications selalu kosong (belum ada pelacakan lamaran)', () => {
    expect(
      filterAndSortJobs(jobs, { ...BASE_INPUT, view: 'applications' }, scores),
    ).toEqual([]);
  });
  it('view saved hanya yang tersimpan', () => {
    const out = filterAndSortJobs(
      jobs,
      {
        ...BASE_INPUT,
        view: 'saved',
        saved: new Set(['https://example.com/jobs/2']),
      },
      scores,
    );
    expect(out.map((j) => j.jobUrl)).toEqual(['https://example.com/jobs/2']);
  });
  it('view recommended hanya yang skornya angka', () => {
    const out = filterAndSortJobs(
      jobs,
      { ...BASE_INPUT, view: 'recommended' },
      scores,
    );
    expect(out.map((j) => j.jobUrl)).toEqual([
      'https://example.com/jobs/1',
      'https://example.com/jobs/2',
    ]);
  });
  it('query cocok ke judul, perusahaan, dan lokasi (tak peduli huruf besar)', () => {
    expect(
      filterAndSortJobs(jobs, { ...BASE_INPUT, query: 'beta' }, scores).map(
        (j) => j.jobUrl,
      ),
    ).toEqual(['https://example.com/jobs/2']);
    expect(
      filterAndSortJobs(jobs, { ...BASE_INPUT, query: 'REMOTE' }, scores).map(
        (j) => j.jobUrl,
      ),
    ).toEqual(['https://example.com/jobs/2']);
  });
  it('filter lokasi, tipe, pengalaman, dan sumber saling mengecilkan hasil', () => {
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, locationFilter: 'remote' },
        scores,
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/2']);
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, typeFilter: 'internship' },
        scores,
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/3']);
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, experienceFilter: 'senior' },
        scores,
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/2']);
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, sourceFilter: 'glints' },
        scores,
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/3']);
    expect(
      filterAndSortJobs(jobs, { ...BASE_INPUT, tab: 'remote' }, scores).map(
        (j) => j.jobUrl,
      ),
    ).toEqual(['https://example.com/jobs/2']);
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, locationFilter: 'onsite' },
        scores,
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/1', 'https://example.com/jobs/3']);
  });
  it('sort newest menaruh tanggal tak terurai paling akhir', () => {
    const mixed = [
      job({
        jobUrl: 'https://example.com/jobs/a',
        datePosted: 'bukan-tanggal',
      }),
      job({ jobUrl: 'https://example.com/jobs/b', datePosted: '2026-11-02' }),
    ];
    expect(
      filterAndSortJobs(
        mixed,
        { ...BASE_INPUT, sort: 'newest' },
        new Map(),
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/jobs/b', 'https://example.com/jobs/a']);
  });
  it('sort title alfabetis', () => {
    expect(
      filterAndSortJobs(jobs, { ...BASE_INPUT, sort: 'title' }, scores).map(
        (j) => j.title,
      ),
    ).toEqual(['Backend Engineer', 'Data Analyst Intern', 'Frontend Engineer']);
  });
  it('sort relevant: skor tertinggi dulu, tanpa skor tetap di urutan hunter', () => {
    expect(
      filterAndSortJobs(jobs, BASE_INPUT, scores).map((j) => j.jobUrl),
    ).toEqual([
      'https://example.com/jobs/1',
      'https://example.com/jobs/2',
      'https://example.com/jobs/3',
    ]);
    const rescored = scoresFor([
      ['https://example.com/jobs/1', 10],
      ['https://example.com/jobs/2', 90],
      ['https://example.com/jobs/3', null],
    ]);
    expect(
      filterAndSortJobs(jobs, BASE_INPUT, rescored).map((j) => j.jobUrl),
    ).toEqual([
      'https://example.com/jobs/2',
      'https://example.com/jobs/1',
      'https://example.com/jobs/3',
    ]);
  });
});

describe('variant remote', () => {
  const jobs = [
    job({ jobUrl: 'https://example.com/remote', isRemote: true }),
    job({
      jobUrl: 'https://example.com/onsite',
      isRemote: false,
      location: 'Jakarta, Indonesia',
    }),
  ];

  it('tab Semua di halaman remote tidak menampilkan lowongan non-remote', () => {
    const result = filterAndSortJobs(
      jobs,
      { ...BASE_INPUT, tab: 'all', variant: 'remote' },
      new Map(),
    );
    expect(result.map((j) => j.jobUrl)).toEqual(['https://example.com/remote']);
  });

  it('jumlah tab dan sumber halaman remote hanya menghitung yang remote', () => {
    expect(countTabs(jobs, 'remote').all).toBe(1);
    expect(countTabs(jobs).all).toBe(2);
    expect(countSources(jobs, 'remote')).toEqual([['LinkedIn', 1]]);
  });
});

describe('filter gaji dan lamaran', () => {
  const bergaji = job({
    jobUrl: 'https://example.com/jobs/gaji',
    salary: {
      currency: 'IDR',
      interval: 'month',
      minAmount: 6_000_000,
      maxAmount: 8_000_000,
    },
  });
  const tanpa = job({ jobUrl: 'https://example.com/jobs/tanpa' });

  it('filter ada gaji hanya meloloskan yang bergaji', () => {
    const hasil = filterAndSortJobs(
      [bergaji, tanpa],
      { ...BASE_INPUT, salaryFilter: 'ada' },
      new Map(),
    );
    expect(hasil.map((j) => j.jobUrl)).toEqual([bergaji.jobUrl]);
  });

  it('filter IDR 5 juta memakai batas atas gaji bulanan IDR', () => {
    const hasil = filterAndSortJobs(
      [bergaji, tanpa],
      { ...BASE_INPUT, salaryFilter: 'idr5' },
      new Map(),
    );
    expect(hasil).toHaveLength(1);
    const hasil10 = filterAndSortJobs(
      [bergaji],
      { ...BASE_INPUT, salaryFilter: 'idr10' },
      new Map(),
    );
    expect(hasil10).toHaveLength(0);
  });

  it('view lamaran menampilkan yang dilacak dan yang tersimpan', () => {
    const hasil = filterAndSortJobs(
      [bergaji, tanpa],
      {
        ...BASE_INPUT,
        view: 'applications',
        tracked: new Set([bergaji.jobUrl]),
        saved: new Set([tanpa.jobUrl]),
      },
      new Map(),
    );
    expect(hasil).toHaveLength(2);
  });
});

describe('filter syarat dari teks deskripsi', () => {
  it('tanpa pengalaman: frasa jelas lolos', () => {
    for (const description of [
      'Tanpa pengalaman, pelatihan disediakan.',
      'Tidak membutuhkan pengalaman kerja.',
      'Pengalaman tidak diperlukan untuk posisi ini.',
      'No experience required. Training provided.',
      'Experience not required.',
      'Fresh graduate dipersilakan melamar.',
      'Fresh graduates welcome to apply.',
      'Terbuka untuk fresh graduate.',
      'Pengalaman 0 tahun boleh melamar.',
    ]) {
      expect(noExperienceText(job({ description })), description).toBe(true);
    }
  });
  it('tanpa pengalaman: judul saja atau teks tidak jelas tidak lolos', () => {
    expect(
      noExperienceText(job({ title: 'Tanpa Pengalaman', description: '' })),
    ).toBe(false);
    expect(
      noExperienceText(
        job({ title: 'Fresh Graduate Staff', description: 'Kerja tim.' }),
      ),
    ).toBe(false);
    expect(noExperienceText(job({ description: 'Entry level.' }))).toBe(false);
  });
  it('tanpa pengalaman: syarat pengalaman lain menggugurkan', () => {
    for (const description of [
      'Tanpa pengalaman, tetapi minimal 2 tahun pengalaman sales.',
      'Fresh graduate dipersilakan, pengalaman magang 1 tahun wajib.',
      'No experience required for senior engineer.',
      'Fresh graduate tidak diterima.',
      'Pengalaman wajib untuk posisi ini.',
    ]) {
      expect(noExperienceText(job({ description })), description).toBe(false);
    }
  });
  it('tanpa ijazah: frasa jelas lolos', () => {
    for (const description of [
      'Tanpa ijazah, yang penting bisa kerja.',
      'Tidak mensyaratkan ijazah.',
      'Ijazah tidak diperlukan.',
      'Tanpa gelar, semua latar belakang boleh melamar.',
      'No degree required.',
      'Degree not required for this role.',
      'Tanpa pendidikan formal, pelatihan di tempat.',
    ]) {
      expect(noDegreeText(job({ description })), description).toBe(true);
    }
  });
  it('tanpa ijazah: pendidikan minimal dan judul saja tidak lolos', () => {
    for (const description of [
      'Pendidikan minimal SMA/SMK sederajat.',
      'Minimal lulusan S1 semua jurusan.',
      'Tanpa ijazah S1, pendidikan minimal SMA.',
      "Bachelor's degree required.",
      'Melampirkan ijazah terakhir.',
    ]) {
      expect(noDegreeText(job({ description })), description).toBe(false);
    }
    expect(noDegreeText(job({ title: 'Tanpa Ijazah', description: '' }))).toBe(
      false,
    );
  });
  it('filterAndSortJobs menerapkan filter syarat', () => {
    const jobs = [
      job({
        jobUrl: 'https://example.com/a',
        description: 'Tanpa pengalaman. Tanpa ijazah.',
      }),
      job({
        jobUrl: 'https://example.com/b',
        description: 'Minimal 3 tahun pengalaman, lulusan S1.',
      }),
      job({ jobUrl: 'https://example.com/c', description: '' }),
    ];
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, requirementFilter: 'tanpa-pengalaman' },
        new Map(),
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/a']);
    expect(
      filterAndSortJobs(
        jobs,
        { ...BASE_INPUT, requirementFilter: 'tanpa-ijazah' },
        new Map(),
      ).map((j) => j.jobUrl),
    ).toEqual(['https://example.com/a']);
  });
});

describe('countFeedStats', () => {
  it('menghitung angka dari feed yang dimuat', () => {
    const jobs = [
      job({
        jobUrl: 'https://example.com/1',
        isRemote: false,
        lastChecked: '2026-12-23',
        salary: {
          currency: 'IDR',
          interval: 'month',
          minAmount: 5_000_000,
          maxAmount: null,
        },
      }),
      job({ jobUrl: 'https://example.com/2', isRemote: true, site: 'glints' }),
      job({ jobUrl: 'https://example.com/3', isRemote: false }),
    ];
    expect(countFeedStats(jobs)).toEqual({
      total: 3,
      onsite: 2,
      remote: 1,
      withSalary: 1,
      sources: 2,
      checked: 1,
    });
    expect(countFeedStats(jobs, 'remote').total).toBe(1);
  });
});

describe('jangkauan remote', () => {
  it('worldwide, everywhere, dan Asia berarti dari mana saja', () => {
    expect(remoteScope(job({ isRemote: true, location: 'Worldwide' }))).toBe(
      'mana-saja',
    );
    expect(
      remoteScope(job({ isRemote: true, location: 'Remote (Everywhere)' })),
    ).toBe('mana-saja');
    expect(
      remoteScope(job({ isRemote: true, location: 'Asia (Remote)' })),
    ).toBe('mana-saja');
    expect(
      remoteScope(
        job({
          isRemote: true,
          location: 'Remote',
          description: 'Work from anywhere in the world.',
        }),
      ),
    ).toBe('mana-saja');
  });

  it('lokasi tempat spesifik berarti satu negara', () => {
    expect(
      remoteScope(
        job({ isRemote: true, location: 'Jakarta Raya (Jarak jauh)' }),
      ),
    ).toBe('satu-negara');
    expect(remoteScope(job({ isRemote: true, location: 'Indonesia' }))).toBe(
      'satu-negara',
    );
  });

  it('restriksi domisili menang atas label worldwide', () => {
    expect(
      remoteScope(
        job({
          isRemote: true,
          location: 'Worldwide',
          description: 'You must be based in Singapore for this role.',
        }),
      ),
    ).toBe('satu-negara');
  });

  it('remote tanpa keterangan masuk tidak disebut, onsite juga', () => {
    expect(remoteScope(job({ isRemote: true, location: 'Remote' }))).toBe(
      'tidak-disebut',
    );
    expect(remoteScope(job({ isRemote: false, location: 'Worldwide' }))).toBe(
      'tidak-disebut',
    );
  });

  it('filter hanya meloloskan jangkauan yang dipilih', () => {
    const jobs = [
      job({ isRemote: true, location: 'Worldwide', jobUrl: 'https://x/1' }),
      job({ isRemote: true, location: 'Jakarta', jobUrl: 'https://x/2' }),
      job({ isRemote: true, location: 'Remote', jobUrl: 'https://x/3' }),
    ];
    const manaSaja = filterAndSortJobs(
      jobs,
      { ...BASE_INPUT, remoteScopeFilter: 'mana-saja' },
      new Map(),
    );
    expect(manaSaja.map((j) => j.jobUrl)).toEqual(['https://x/1']);
    const satuNegara = filterAndSortJobs(
      jobs,
      { ...BASE_INPUT, remoteScopeFilter: 'satu-negara' },
      new Map(),
    );
    expect(satuNegara.map((j) => j.jobUrl)).toEqual(['https://x/2']);
  });
});
