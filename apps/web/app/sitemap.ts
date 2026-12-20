import type { MetadataRoute } from 'next';
import { allPosts } from '@/lib/blog/posts';
import { fetchHunterFeed } from '@/lib/cv/hunter-feed';
import { jobSlug } from '@/lib/cv/hunter';
import { PUBLIC_PATHS, SITE_URL } from '@/lib/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = PUBLIC_PATHS.map((path) => ({
    url: `${SITE_URL}${path === '/' ? '' : path}`,
    // Halaman lowongan berganti tiap hari mengikuti feed hunter.
    changeFrequency:
      path.startsWith('/lowongan') || path === '/kabar' ? 'daily' : 'monthly',
    priority:
      path === '/'
        ? 1
        : path === '/lowongan'
          ? 0.9
          : path === '/lowongan/remote'
            ? 0.85
            : path === '/kabar'
              ? 0.8
              : path === '/templates'
                ? 0.8
                : path === '/artikel'
                  ? 0.7
                  : 0.3,
  }));

  // Posts are newer and more specific than the index, so they get their own lastModified.
  const posts: MetadataRoute.Sitemap = allPosts().map((post) => ({
    url: `${SITE_URL}/artikel/${post.slug}`,
    lastModified: post.datePublished,
    changeFrequency: 'yearly',
    priority: 0.6,
  }));

  // Satu halaman per lowongan, supaya bisa ketemu mesin pencari.
  const feed = await fetchHunterFeed();
  const seenSlugs = new Set<string>();
  const jobs: MetadataRoute.Sitemap = (feed?.jobs ?? []).flatMap((job) => {
    const slug = jobSlug(job);
    if (!slug || seenSlugs.has(slug)) return [];
    seenSlugs.add(slug);
    const posted = Date.parse(job.datePosted);
    return [
      {
        url: `${SITE_URL}/lowongan/${slug}`,
        lastModified: Number.isNaN(posted) ? undefined : job.datePosted,
        changeFrequency: 'daily' as const,
        priority: 0.6,
      },
    ];
  });

  return [...pages, ...posts, ...jobs];
}
