import type { MetadataRoute } from 'next';
import {
  getEditionDates,
  getPublishedArticleIds,
} from '../../../web/src/lib/publication';
import { getSiteUrl } from '../lib/site-url';

export const dynamic = 'force-static';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [articleIds, editionDates] = await Promise.all([
    getPublishedArticleIds(),
    getEditionDates(),
  ]);

  return [
    {
      url: new URL('/', siteUrl).toString(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: new URL('/archive/', siteUrl).toString(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: new URL('/about/', siteUrl).toString(),
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: new URL('/standalone/', siteUrl).toString(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    ...editionDates.map((date) => ({
      url: new URL(
        `/editions/${date.toISOString().slice(0, 10)}/`,
        siteUrl,
      ).toString(),
      lastModified: date,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...articleIds.map((id) => ({
      url: new URL(`/articles/${id}/`, siteUrl).toString(),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ];
}
