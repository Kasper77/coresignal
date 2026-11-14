import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Category, DiscoveredArticle } from '@coresignal/domain';
import type { createDatabase } from './client.js';
import { rawArticles, sources } from './schema.js';

type Database = ReturnType<typeof createDatabase>['db'];

export interface NewSource {
  name: string;
  url: string;
  feedUrl: string;
  categories: Category[];
}

export function createIngestionRepository(db: Database) {
  return {
    async listEnabledSources() {
      const rows = await db
        .select({
          id: sources.id,
          name: sources.name,
          feedUrl: sources.feedUrl,
        })
        .from(sources)
        .where(and(eq(sources.enabled, true), isNotNull(sources.feedUrl)));

      return rows.flatMap((row) =>
        row.feedUrl
          ? [{ id: row.id, name: row.name, feedUrl: row.feedUrl }]
          : [],
      );
    },

    async saveArticles(sourceId: string, articles: DiscoveredArticle[]) {
      if (articles.length === 0) {
        return { inserted: 0, duplicates: 0 };
      }

      const rows = articles.map((article) => ({
        sourceId,
        canonicalUrl: article.canonicalUrl,
        title: article.title,
        contentFingerprint: article.contentFingerprint,
        ...(article.summary ? { feedSummary: article.summary } : {}),
        ...(article.author ? { author: article.author } : {}),
        ...(article.publishedAt ? { publishedAt: article.publishedAt } : {}),
      }));

      const existingRows = await db
        .select({ canonicalUrl: rawArticles.canonicalUrl })
        .from(rawArticles)
        .where(
          inArray(
            rawArticles.canonicalUrl,
            rows.map((row) => row.canonicalUrl),
          ),
        );
      const existingUrls = new Set(
        existingRows.map((row) => row.canonicalUrl),
      );

      const affected = await db
        .insert(rawArticles)
        .values(rows)
        .onConflictDoUpdate({
          target: rawArticles.canonicalUrl,
          set: {
            feedSummary: sql`COALESCE(${rawArticles.feedSummary}, EXCLUDED.feed_summary)`,
          },
        })
        .returning({ canonicalUrl: rawArticles.canonicalUrl });

      const inserted = affected.filter(
        (row) => !existingUrls.has(row.canonicalUrl),
      ).length;

      return {
        inserted,
        duplicates: rows.length - inserted,
      };
    },

    async addSource(source: NewSource) {
      await db
        .insert(sources)
        .values({
          ...source,
          enabled: true,
        })
        .onConflictDoUpdate({
          target: sources.url,
          set: {
            name: source.name,
            feedUrl: source.feedUrl,
            categories: source.categories,
            enabled: true,
            updatedAt: new Date(),
          },
        });
    },
  };
}

export type IngestionRepository = ReturnType<typeof createIngestionRepository>;
