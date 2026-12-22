import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchHunterFeed } from './hunter-feed';
import { HUNTER_FEED_URL } from './hunter';

const feedBody = (title: string) => [
  {
    site: 'linkedin',
    title,
    company: 'Contoh Corp',
    location: 'Remote',
    date_posted: '2026-12-23',
    job_url: `https://example.com/jobs/${title}`,
    description: 'd'.repeat(10_000),
  },
];

const okResponse = (title: string) =>
  ({ ok: true, status: 200, json: async () => feedBody(title) }) as Response;

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  delete (globalThis as Record<string, unknown>).__ayokerjaHunterFeedCache;
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('fetchHunterFeed', () => {
  it('mengunduh sekali lalu melayani dari memori selama TTL, tanpa Data Cache Next', async () => {
    fetchMock.mockResolvedValue(okResponse('Satu'));

    const first = await fetchHunterFeed();
    const second = await fetchHunterFeed();

    expect(first?.jobs[0].title).toBe('Satu');
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Regresi: feed di atas 2 MB ditolak Data Cache Next. Fetch harus
    // no-store dan tidak boleh membawa opsi next.revalidate lagi.
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(HUNTER_FEED_URL);
    expect(init?.cache).toBe('no-store');
    expect(init).not.toHaveProperty('next');
    // Deskripsi tidak dipotong demi cache.
    expect(first?.jobs[0].description).toHaveLength(10_000);
  });

  it('menggabungkan request bersamaan jadi satu unduhan', async () => {
    let resolveFetch: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const pending = Promise.all([
      fetchHunterFeed(),
      fetchHunterFeed(),
      fetchHunterFeed(),
    ]);
    resolveFetch(okResponse('Bersama'));

    const results = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results[0]?.jobs[0].title).toBe('Bersama');
    expect(results[1]).toBe(results[0]);
    expect(results[2]).toBe(results[0]);
  });

  it('setelah TTL melayani salinan lama dan menyegarkan di latar', async () => {
    fetchMock.mockResolvedValueOnce(okResponse('Lama'));
    await fetchHunterFeed();

    vi.setSystemTime(new Date('2026-12-23T06:00:01Z'));
    fetchMock.mockResolvedValueOnce(okResponse('Baru'));

    const stale = await fetchHunterFeed();
    expect(stale?.jobs[0].title).toBe('Lama');

    await vi.waitFor(async () => {
      expect((await fetchHunterFeed())?.jobs[0].title).toBe('Baru');
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refresh gagal tetap melayani salinan lama dan tidak menghantam GitHub', async () => {
    fetchMock.mockResolvedValueOnce(okResponse('Lama'));
    await fetchHunterFeed();

    vi.setSystemTime(new Date('2026-12-23T06:00:01Z'));
    fetchMock.mockRejectedValue(new Error('jaringan putus'));

    expect((await fetchHunterFeed())?.jobs[0].title).toBe('Lama');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    // Dalam jeda retry, request berikutnya tidak mengunduh lagi.
    expect((await fetchHunterFeed())?.jobs[0].title).toBe('Lama');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tanpa salinan dan feed gagal, mengembalikan null lalu mencoba lagi setelah jeda', async () => {
    fetchMock.mockRejectedValueOnce(new Error('jaringan putus'));
    expect(await fetchHunterFeed()).toBeNull();
    expect(await fetchHunterFeed()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-23T05:01:01Z'));
    fetchMock.mockResolvedValueOnce(okResponse('Pulih'));
    expect((await fetchHunterFeed())?.jobs[0].title).toBe('Pulih');
  });

  it('feed kosong tidak menimpa salinan lama', async () => {
    fetchMock.mockResolvedValueOnce(okResponse('Lama'));
    await fetchHunterFeed();

    vi.setSystemTime(new Date('2026-12-23T06:00:01Z'));
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [],
    } as Response);

    expect((await fetchHunterFeed())?.jobs[0].title).toBe('Lama');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect((await fetchHunterFeed())?.jobs[0].title).toBe('Lama');
  });
});
