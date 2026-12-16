import {
  BRIEFING_TTL_DAYS,
  MAX_BRIEFING_DURATION_SECONDS,
} from '@coresignal/domain';
import { and, desc, eq, gt, isNotNull, isNull, lte } from 'drizzle-orm';
import type { createDatabase } from './client.js';
import { articleBriefings, editorialArticles, publications } from './schema.js';
type Database = ReturnType<typeof createDatabase>['db'];
export function createArticleBriefingRepository(db: Database) {
  return {
    async listPublishedArticlesMissingBriefings(limit = 1, articleId?: string) {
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
            gt(publications.position, 0),
            isNull(articleBriefings.id),
            articleId ? eq(editorialArticles.id, articleId) : undefined,
          ),
        )
        .orderBy(desc(publications.editionDate), publications.position)
        .limit(Math.max(1, Math.min(limit, 5)));
    },
    async createPendingBriefing(
      editorialArticleId: string,
      storyboard: unknown = null,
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
      storyboard: unknown,
    ) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'rendering', provider, providerRenderId, storyboard })
        .where(
          and(
            eq(articleBriefings.id, id),
            eq(articleBriefings.status, 'pending'),
          ),
        )
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async discardPending(id: string) {
      await db
        .delete(articleBriefings)
        .where(
          and(
            eq(articleBriefings.id, id),
            eq(articleBriefings.status, 'pending'),
          ),
        );
    },
    async findRendering(provider: string, articleId?: string) {
      const [row] = await db
        .select({
          id: articleBriefings.id,
          providerRenderId: articleBriefings.providerRenderId,
          storyboard: articleBriefings.storyboard,
          createdAt: articleBriefings.createdAt,
        })
        .from(articleBriefings)
        .where(
          and(
            eq(articleBriefings.status, 'rendering'),
            eq(articleBriefings.provider, provider),
            articleId
              ? eq(articleBriefings.editorialArticleId, articleId)
              : undefined,
          ),
        )
        .orderBy(articleBriefings.createdAt, articleBriefings.id)
        .limit(1);
      return row ?? null;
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
        input.durationSeconds > MAX_BRIEFING_DURATION_SECONDS
      ) {
        throw new Error(
          'Ready briefing requires an object key and a duration from 1–30 seconds.',
        );
      }
      const readyAt = input.readyAt ?? new Date();
      const expiresAt = new Date(
        readyAt.getTime() + BRIEFING_TTL_DAYS * 86_400_000,
      );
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
        .where(
          and(
            eq(articleBriefings.id, input.id),
            eq(articleBriefings.status, 'rendering'),
          ),
        )
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async markFailed(
      id: string,
      status: 'pending' | 'rendering',
      errorCode: string,
    ) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'failed', lastErrorCode: errorCode.slice(0, 64) })
        .where(
          and(eq(articleBriefings.id, id), eq(articleBriefings.status, status)),
        )
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
    async listExpired(provider: string, now: Date, limit = 100) {
      return db
        .select({
          id: articleBriefings.id,
          objectKey: articleBriefings.objectKey,
        })
        .from(articleBriefings)
        .where(
          and(
            eq(articleBriefings.status, 'ready'),
            eq(articleBriefings.provider, provider),
            isNotNull(articleBriefings.objectKey),
            lte(articleBriefings.expiresAt, now),
          ),
        )
        .orderBy(articleBriefings.expiresAt, articleBriefings.id)
        .limit(limit);
    },
    async markExpired(id: string, objectKey: string, now: Date) {
      const [row] = await db
        .update(articleBriefings)
        .set({ status: 'expired', objectKey: null })
        .where(
          and(
            eq(articleBriefings.id, id),
            eq(articleBriefings.status, 'ready'),
            eq(articleBriefings.objectKey, objectKey),
            lte(articleBriefings.expiresAt, now),
          ),
        )
        .returning({ id: articleBriefings.id });
      return Boolean(row);
    },
  };
}
