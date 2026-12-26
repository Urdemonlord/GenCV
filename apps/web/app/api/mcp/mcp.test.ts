import { describe, expect, it } from 'vitest';
import type { HunterJob } from '@/lib/cv/hunter';
import { handleMcpMessage, isOriginAllowed } from './mcp';

const job = (over: Partial<HunterJob>): HunterJob => ({
  site: 'linkedin',
  title: 'Frontend Developer',
  company: 'Contoh Tech',
  companyLogo: '',
  location: 'Remote, Indonesia',
  datePosted: '2026-12-20',
  lastChecked: '2026-12-24',
  jobType: 'fulltime',
  isRemote: true,
  jobUrl: 'https://www.linkedin.com/jobs/view/1234567890',
  description:
    'Kami mencari developer React dan TypeScript. Tanpa pengalaman dipersilakan, fresh graduate welcome. Tanpa ijazah.',
  flagDemoLike: false,
  salary: {
    currency: 'IDR',
    interval: 'month',
    minAmount: 5_000_000,
    maxAmount: 8_000_000,
  },
  ...over,
});

const jobs: HunterJob[] = [
  job({}),
  job({
    site: 'glints',
    title: 'Admin Gudang',
    company: 'Logistik Semarang',
    location: 'Semarang, Jawa Tengah',
    datePosted: '2026-12-25',
    isRemote: false,
    jobUrl:
      'https://glints.com/id/opportunities/jobs/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    description:
      'Mengelola stok gudang. Minimal pendidikan SMA, pengalaman 2 tahun diperlukan.',
    salary: null,
  }),
  job({
    title: 'Backend Developer',
    company: 'Data Nusantara',
    location: 'Jakarta',
    datePosted: '2026-12-22',
    isRemote: false,
    jobUrl: 'https://www.linkedin.com/jobs/view/9876543210',
    description: 'Membangun API dengan Node.js dan PostgreSQL.',
    salary: {
      currency: 'USD',
      interval: 'month',
      minAmount: 2000,
      maxAmount: 3000,
    },
  }),
];

const call = (name: string, args: Record<string, unknown> = {}) => {
  const response = handleMcpMessage(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    },
    jobs,
  );
  const result = response?.result as
    { structuredContent: Record<string, unknown> } | undefined;
  return { response, structured: result?.structuredContent };
};

describe('MCP Ayo Kerja', () => {
  it('initialize membalas versi protokol yang didukung dan nama server', () => {
    const response = handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 'a',
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {} },
      },
      jobs,
    );
    const result = response?.result as {
      protocolVersion: string;
      serverInfo: { name: string };
    };
    expect(result.protocolVersion).toBe('2025-06-18');
    expect(result.serverInfo.name).toBe('ayo-kerja');
  });

  it('notifikasi tidak dibalas, ping dibalas kosong', () => {
    expect(
      handleMcpMessage(
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        jobs,
      ),
    ).toBeNull();
    expect(
      handleMcpMessage({ jsonrpc: '2.0', id: 2, method: 'ping' }, jobs)?.result,
    ).toEqual({});
  });

  it('tools/list memuat empat tool read-only', () => {
    const response = handleMcpMessage(
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      jobs,
    );
    const tools = (response?.result as { tools: { name: string }[] }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      'search_jobs',
      'get_job',
      'job_stats',
      'match_cv',
    ]);
  });

  it('search_jobs menyaring query, remote, kota, gaji, dan syarat', () => {
    expect(
      call('search_jobs', { query: 'react' }).structured?.total_matched,
    ).toBe(1);
    expect(
      call('search_jobs', { work_mode: 'remote' }).structured?.total_matched,
    ).toBe(1);
    expect(
      call('search_jobs', { work_mode: 'onsite', city: 'semarang' }).structured
        ?.total_matched,
    ).toBe(1);
    expect(
      call('search_jobs', { min_salary_idr_monthly: 6_000_000 }).structured
        ?.total_matched,
    ).toBe(1);
    expect(
      call('search_jobs', { no_experience: true, no_degree: true }).structured
        ?.total_matched,
    ).toBe(1);
    const all = call('search_jobs', { limit: 2 }).structured;
    expect(all?.total_matched).toBe(3);
    expect(all?.returned).toBe(2);
    // Urut terbaru dulu.
    expect((all?.jobs as { title: string }[])[0].title).toBe('Admin Gudang');
  });

  it('get_job dari id dan job_url, deskripsi penuh', () => {
    const byId = call('get_job', { id: 'linkedin-1234567890' }).structured;
    expect(byId?.title).toBe('Frontend Developer');
    expect(byId?.description).toContain('TypeScript');
    const byUrl = call('get_job', {
      job_url: 'https://www.linkedin.com/jobs/view/9876543210',
    }).structured;
    expect(byUrl?.company).toBe('Data Nusantara');
  });

  it('job_stats menghitung total, remote, onsite, dan per sumber', () => {
    const stats = call('job_stats').structured;
    expect(stats?.total).toBe(3);
    expect(stats?.remote).toBe(1);
    expect(stats?.onsite).toBe(2);
    expect(stats?.by_source).toMatchObject({ LinkedIn: 2, Glints: 1 });
  });

  it('match_cv memberi skor dan kata kunci cocok serta kurang', () => {
    const match = call('match_cv', {
      cv_text: 'Frontend developer berpengalaman React tiga tahun.',
      id: 'linkedin-1234567890',
    }).structured;
    expect(match?.matched).toContain('react');
    expect(match?.missing).toContain('typescript');
    expect(match?.score).toBe(50);
  });

  it('input jahat ditolak sebagai invalid params', () => {
    const bad: [string, Record<string, unknown>][] = [
      ['search_jobs', { work_mode: 'hybrid' }],
      ['search_jobs', { limit: 'banyak' }],
      ['search_jobs', { min_salary_idr_monthly: -1 }],
      ['search_jobs', { query: 'x'.repeat(101) }],
      ['search_jobs', { city: 'x'.repeat(101) }],
      ['search_jobs', { limit: 0 }],
      ['search_jobs', { limit: -1 }],
      ['search_jobs', { limit: 999 }],
      ['search_jobs', { asing: true }],
      ['job_stats', { asing: true }],
      ['get_job', {}],
      [
        'get_job',
        { id: 'linkedin-1234567890', job_url: 'https://x.example/1' },
      ],
      ['match_cv', { cv_text: 'React' }],
      ['get_job', { id: 'tidak-ada' }],
      ['match_cv', { cv_text: '', id: 'linkedin-1234567890' }],
      ['match_cv', { cv_text: 'x'.repeat(50_001), id: 'linkedin-1234567890' }],
      ['kirim_lamaran', {}],
    ];
    for (const [name, args] of bad) {
      expect(call(name, args).response?.error?.code).toBe(-32602);
    }
    expect(
      handleMcpMessage(
        { jsonrpc: '2.0', id: 9, method: 'resources/list' },
        jobs,
      )?.error?.code,
    ).toBe(-32601);
    expect(handleMcpMessage('bukan objek', jobs)?.error?.code).toBe(-32600);
    // Origin: https host sama boleh, http host sama dan host lain ditolak.
    expect(
      isOriginAllowed(
        'https://ayokerja.meowlabs.id',
        'https://ayokerja.meowlabs.id/api/mcp',
      ),
    ).toBe(true);
    expect(
      isOriginAllowed(
        'http://ayokerja.meowlabs.id',
        'https://ayokerja.meowlabs.id/api/mcp',
      ),
    ).toBe(false);
    expect(
      isOriginAllowed(
        'https://jahat.example',
        'https://ayokerja.meowlabs.id/api/mcp',
      ),
    ).toBe(false);
    expect(
      isOriginAllowed('http://localhost:3000', 'http://localhost:3000/api/mcp'),
    ).toBe(true);
    expect(
      handleMcpMessage([{ jsonrpc: '2.0', id: 1, method: 'ping' }], jobs)?.error
        ?.code,
    ).toBe(-32600);
  });
});
