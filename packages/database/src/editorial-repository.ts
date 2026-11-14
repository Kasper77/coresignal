import { and, desc, eq, gte, notInArray } from 'drizzle-orm';
import type { GeneratedEditorialContent } from '@coresignal/domain';
import type { createDatabase } from './client.js';
import {
  articleScores,
  editorialArticles,
  rawArticles,
  sources,
} from './schema.js';

type Database = ReturnType<typeof createDatabase>['db'];

export interface SaveEditorialDraftInput extends GeneratedEditorialContent {
  rawArticleId: string;
}

export function createEditorialRepository(db: Database) {
  return {
    async listCandidatesWithoutDraft(
      promptVersion: string,
      scoringVersion: string,
      minimumScore: number,
      limit = 5,
    ) {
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
            eq(articleScores.scoringVersion, scoringVersion),
            gte(articleScores.total, minimumScore),
            notInArray(rawArticles.id, existingDrafts),
          ),
        )
        .orderBy(desc(articleScores.total), desc(rawArticles.publishedAt))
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
  };
}

export type EditorialRepository = ReturnType<typeof createEditorialRepository>;
