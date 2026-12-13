import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import {
  MIN_SOURCE_WORDS,
  type GeneratedEditorialContent,
} from '@coresignal/domain';
import { SCORING_VERSION } from '@coresignal/ranking';
import type { createDatabase } from './client.js';
import { priorityEditorialSource } from './editorial-source-priority.js';
import {
  articleScores,
  editorialArticles,
  editorialEvaluations,
  publications,
  rawArticles,
  sources,
} from './schema.js';

type Database = ReturnType<typeof createDatabase>['db'];

export interface SaveEditorialDraftInput extends GeneratedEditorialContent {
  rawArticleId: string;
}

export function createEditorialRepository(db: Database) {
  const publishedRawArticleIds = db
    .select({ rawArticleId: editorialArticles.rawArticleId })
    .from(publications)
    .innerJoin(
      editorialArticles,
      eq(publications.editorialArticleId, editorialArticles.id),
    );

  function freshnessBounds() {
    const now = new Date();
    return {
      now,
      cutoff: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
    };
  }
  return {
    async listCandidatesWithoutDraft(
      promptVersion: string,
      scoringVersion: string,
      minimumScore: number,
      limit = 5,
      canonicalUrl?: string,
    ) {
      const { now, cutoff } = freshnessBounds();
      const existingDrafts = db
        .select({ rawArticleId: editorialArticles.rawArticleId })
        .from(editorialArticles)
        .where(eq(editorialArticles.promptVersion, promptVersion));

      return db
        .select({
          id: rawArticles.id,
          title: rawArticles.title,
          summary: rawArticles.feedSummary,
          canonicalUrl: rawArticles.canonicalUrl,
          author: rawArticles.author,
          sourceName: sources.name,
          category: articleScores.category,
          score: articleScores.total,
        })
        .from(articleScores)
        .innerJoin(rawArticles, eq(articleScores.rawArticleId, rawArticles.id))
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .where(
          and(
            eq(sources.enabled, true),
            // Short summaries would otherwise occupy the same limited slots on every run.
            sql`regexp_count(${rawArticles.feedSummary}, '[^[:space:]]+') >= ${MIN_SOURCE_WORDS}`,
            eq(articleScores.scoringVersion, scoringVersion),
            or(
              priorityEditorialSource(),
              gte(articleScores.total, minimumScore),
            ),
            isNotNull(rawArticles.publishedAt),
            gte(rawArticles.publishedAt, cutoff),
            lte(rawArticles.publishedAt, now),
            notInArray(rawArticles.id, existingDrafts),
            notInArray(rawArticles.id, publishedRawArticleIds),
            canonicalUrl
              ? eq(rawArticles.canonicalUrl, canonicalUrl)
              : undefined,
          ),
        )
        .orderBy(
          desc(priorityEditorialSource()),
          desc(articleScores.total),
          desc(rawArticles.publishedAt),
        )
        .limit(limit);
    },

    async saveDraft(input: SaveEditorialDraftInput) {
      const [saved] = await db
        .insert(editorialArticles)
        .values({
          rawArticleId: input.rawArticleId,
          headline: input.headline,
          category: input.category,
          bigIdea: input.bigIdea,
          whyItMatters: input.whyItMatters,
          keyInsights: input.keyInsights,
          practicalTakeaways: input.practicalTakeaways,
          originalSource: input.originalSource,
          wordCount: input.wordCount,
          readingTimeMinutes: input.readingTimeMinutes,
          promptVersion: input.promptVersion,
          model: input.model,
          status: 'draft',
        })
        .onConflictDoNothing({
          target: [
            editorialArticles.rawArticleId,
            editorialArticles.promptVersion,
          ],
        })
        .returning({
          id: editorialArticles.id,
          rawArticleId: editorialArticles.rawArticleId,
          status: editorialArticles.status,
        });

      return saved ?? null;
    },

    async getValidatedArticleByCanonicalUrl(canonicalUrl: string) {
      const [article] = await db
        .select({
          headline: editorialArticles.headline,
          category: editorialArticles.category,
          bigIdea: editorialArticles.bigIdea,
          whyItMatters: editorialArticles.whyItMatters,
          keyInsights: editorialArticles.keyInsights,
          practicalTakeaways: editorialArticles.practicalTakeaways,
          originalSource: editorialArticles.originalSource,
          wordCount: editorialArticles.wordCount,
          readingTimeMinutes: editorialArticles.readingTimeMinutes,
          status: editorialArticles.status,
          sourceTitle: rawArticles.title,
          sourceUrl: rawArticles.canonicalUrl,
          sourceName: sources.name,
          author: rawArticles.author,
        })
        .from(editorialArticles)
        .innerJoin(
          rawArticles,
          eq(editorialArticles.rawArticleId, rawArticles.id),
        )
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .where(
          and(
            eq(editorialArticles.status, 'validated'),
            eq(rawArticles.canonicalUrl, canonicalUrl),
          ),
        )
        .limit(1);

      return article ?? null;
    },

    async listDraftsPendingValidation(limit = 5, canonicalUrl?: string) {
      const { now, cutoff } = freshnessBounds();
      return db
        .select({
          editorialArticleId: editorialArticles.id,
          rawArticleId: rawArticles.id,
          title: rawArticles.title,
          summary: rawArticles.feedSummary,
          canonicalUrl: rawArticles.canonicalUrl,
          author: rawArticles.author,
          sourceName: sources.name,
          score: articleScores.total,
          headline: editorialArticles.headline,
          category: editorialArticles.category,
          bigIdea: editorialArticles.bigIdea,
          whyItMatters: editorialArticles.whyItMatters,
          keyInsights: editorialArticles.keyInsights,
          practicalTakeaways: editorialArticles.practicalTakeaways,
          originalSource: editorialArticles.originalSource,
          wordCount: editorialArticles.wordCount,
          readingTimeMinutes: editorialArticles.readingTimeMinutes,
          model: editorialArticles.model,
          promptVersion: editorialArticles.promptVersion,
          validationAttempts: editorialArticles.validationAttempts,
        })
        .from(editorialArticles)
        .innerJoin(
          rawArticles,
          eq(editorialArticles.rawArticleId, rawArticles.id),
        )
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .innerJoin(
          articleScores,
          eq(articleScores.rawArticleId, rawArticles.id),
        )
        .where(
          and(
            eq(editorialArticles.status, 'draft'),
            eq(articleScores.scoringVersion, SCORING_VERSION),
            isNotNull(rawArticles.publishedAt),
            gte(rawArticles.publishedAt, cutoff),
            lte(rawArticles.publishedAt, now),
            notInArray(rawArticles.id, publishedRawArticleIds),
            canonicalUrl
              ? eq(rawArticles.canonicalUrl, canonicalUrl)
              : undefined,
          ),
        )
        .orderBy(
          desc(priorityEditorialSource()),
          asc(editorialArticles.createdAt),
        )
        .limit(limit);
    },

    async saveRetryDraft(input: {
      editorialArticleId: string;
      rawArticleId: string;
      draft: GeneratedEditorialContent;
      reasons: unknown;
      validationPromptVersion: string;
    }) {
      return db.transaction(async (tx) => {
        const [updated] = await tx
          .update(editorialArticles)
          .set({
            headline: input.draft.headline,
            category: input.draft.category,
            bigIdea: input.draft.bigIdea,
            whyItMatters: input.draft.whyItMatters,
            keyInsights: input.draft.keyInsights,
            practicalTakeaways: input.draft.practicalTakeaways,
            originalSource: input.draft.originalSource,
            wordCount: input.draft.wordCount,
            readingTimeMinutes: input.draft.readingTimeMinutes,
            model: input.draft.model,
            promptVersion: input.draft.promptVersion,
            validationAttempts: 1,
          })
          .where(
            and(
              eq(editorialArticles.id, input.editorialArticleId),
              eq(editorialArticles.status, 'draft'),
              eq(editorialArticles.validationAttempts, 0),
            ),
          )
          .returning({ id: editorialArticles.id });

        if (!updated) return false;

        await tx.insert(editorialEvaluations).values({
          rawArticleId: input.rawArticleId,
          passed: false,
          reasons: input.reasons,
          promptVersion: input.validationPromptVersion,
        });
        return true;
      });
    },

    async completeValidation(input: {
      editorialArticleId: string;
      rawArticleId: string;
      passed: boolean;
      reasons: unknown;
      validationPromptVersion: string;
    }) {
      return db.transaction(async (tx) => {
        const [updated] = await tx
          .update(editorialArticles)
          .set({ status: input.passed ? 'validated' : 'rejected' })
          .where(
            and(
              eq(editorialArticles.id, input.editorialArticleId),
              eq(editorialArticles.status, 'draft'),
            ),
          )
          .returning({ id: editorialArticles.id });

        if (!updated) return false;

        await tx.insert(editorialEvaluations).values({
          rawArticleId: input.rawArticleId,
          passed: input.passed,
          reasons: input.reasons,
          promptVersion: input.validationPromptVersion,
        });
        return true;
      });
    },
  };
}

export type EditorialRepository = ReturnType<typeof createEditorialRepository>;
