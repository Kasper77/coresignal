import { and, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { createDatabase } from './client.js';
import { articleBriefings, editorialArticles, publications } from './schema.js';
type Database = ReturnType<typeof createDatabase>['db'];
export function createArticleBriefingRepository(db: Database) {
  return {
    async listPublishedArticlesMissingBriefings(limit = 1) {
      return db
        .select({
          editorialArticleId: editorialArticles.id,
          headline: editorialArticles.headline,
          category: editorialArticles.category,
          bigIdea: editorialArticles.bigIdea,
          whyItMatters: editorialArticles.whyItMatters,
          keyInsights: editorialArticles.keyInsights,
        })
        .from(publications)
        .innerJoin(
          editorialArticles,
          eq(publications.editorialArticleId, editorialArticles.id),
        )
        .leftJoin(
          articleBriefings,
          eq(articleBriefings.editorialArticleId, editorialArticles.id),
        )
        .where(
          and(
            eq(editorialArticles.status, 'published'),
            isNull(articleBriefings.id),
          ),
        )
        .orderBy(publications.publishedAt)
        .limit(Math.max(1, Math.min(limit, 5)));
    },
    async createPendingBriefing(
      editorialArticleId: string,
      storyboard: unknown,
    ) {
      const [row] = await db
        .insert(articleBriefings)
        .values({ editorialArticleId, storyboard })
        .onConflictDoNothing({ target: articleBriefings.editorialArticleId })
        .returning({ id: articleBriefings.id });
      return row ?? null;
    },
    async markRendering(
      id: string,
      provider: string,
      providerRenderId: string,
    ) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'rendering', provider, providerRenderId })
        .where(
          and(
            eq(articleBriefings.id, id),
            or(
              eq(articleBriefings.status, 'pending'),
              eq(articleBriefings.status, 'failed'),
            ),
          ),
        )
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async markReady(input: {
      id: string;
      objectKey: string;
      durationSeconds: number;
      readyAt?: Date;
    }) {
      if (
        !input.objectKey.trim() ||
        !Number.isInteger(input.durationSeconds) ||
        input.durationSeconds < 1 ||
        input.durationSeconds > 30
      ) {
        throw new Error(
          'Ready briefing requires an object key and a duration from 1–30 seconds.',
        );
      }
      const readyAt = input.readyAt ?? new Date();
      const expiresAt = new Date(readyAt.getTime() + 60 * 86400000);
      const [row] = await db
        .update(articleBriefings)
        .set({
          status: 'ready',
          objectKey: input.objectKey,
          durationSeconds: input.durationSeconds,
          readyAt,
          expiresAt,
          lastErrorCode: null,
        })
        .where(eq(articleBriefings.id, input.id))
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async markFailed(id: string, errorCode: string) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'failed', lastErrorCode: errorCode.slice(0, 64) })
        .where(eq(articleBriefings.id, id))
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async listExpired(now = new Date(), limit = 100) {
      return db
        .select({
          id: articleBriefings.id,
          objectKey: articleBriefings.objectKey,
        })
        .from(articleBriefings)
        .where(
          and(
            eq(articleBriefings.status, 'ready'),
            isNotNull(articleBriefings.objectKey),
            lte(articleBriefings.expiresAt, now),
          ),
        )
        .limit(limit);
    },
    async markExpired(id: string) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'expired', objectKey: null })
        .where(eq(articleBriefings.id, id))
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
  };
}
