import { and, asc, desc, eq, gte, notInArray } from 'drizzle-orm';
import type { ArticleScore } from '@coresignal/ranking';
import type { createDatabase } from './client.js';
import { articleScores, rawArticles, sources } from './schema.js';

type Database = ReturnType<typeof createDatabase>['db'];

export function createRankingRepository(db: Database) {
  return {
    async listUnscoredArticles(scoringVersion: string, limit = 100) {
      const scoredIds = db
        .select({ rawArticleId: articleScores.rawArticleId })
        .from(articleScores)
        .where(eq(articleScores.scoringVersion, scoringVersion));

      return db
        .select({
          id: rawArticles.id,
          sourceId: rawArticles.sourceId,
          title: rawArticles.title,
          summary: rawArticles.feedSummary,
          canonicalUrl: rawArticles.canonicalUrl,
          contentFingerprint: rawArticles.contentFingerprint,
          author: rawArticles.author,
          publishedAt: rawArticles.publishedAt,
          discoveredAt: rawArticles.discoveredAt,
          sourceName: sources.name,
          categories: sources.categories,
        })
        .from(rawArticles)
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .where(
          and(
            eq(sources.enabled, true),
            notInArray(rawArticles.id, scoredIds),
          ),
        )
        .orderBy(asc(rawArticles.discoveredAt))
        .limit(limit);
    },

    async saveScore(rawArticleId: string, score: ArticleScore) {
      await db
        .insert(articleScores)
        .values({
          rawArticleId,
          category: score.category,
          relevance: score.relevance,
          practicalApplicability: score.practicalApplicability,
          novelty: score.novelty,
          technicalDepth: score.technicalDepth,
          industryImpact: score.industryImpact,
          total: score.total,
          scoringVersion: score.scoringVersion,
          rationale: score.rationale,
        })
        .onConflictDoUpdate({
          target: [articleScores.rawArticleId, articleScores.scoringVersion],
          set: {
            category: score.category,
            relevance: score.relevance,
            practicalApplicability: score.practicalApplicability,
            novelty: score.novelty,
            technicalDepth: score.technicalDepth,
            industryImpact: score.industryImpact,
            total: score.total,
            rationale: score.rationale,
            evaluatedAt: new Date(),
          },
        });
    },

    async listRankedCandidates(
      scoringVersion: string,
      minimumScore: number,
      limit = 100,
    ) {
      return db
        .select({
          id: rawArticles.id,
          sourceId: rawArticles.sourceId,
          sourceName: sources.name,
          title: rawArticles.title,
          summary: rawArticles.feedSummary,
          canonicalUrl: rawArticles.canonicalUrl,
          contentFingerprint: rawArticles.contentFingerprint,
          author: rawArticles.author,
          publishedAt: rawArticles.publishedAt,
          discoveredAt: rawArticles.discoveredAt,
          categories: sources.categories,
          category: articleScores.category,
          relevance: articleScores.relevance,
          practicalApplicability: articleScores.practicalApplicability,
          novelty: articleScores.novelty,
          technicalDepth: articleScores.technicalDepth,
          industryImpact: articleScores.industryImpact,
          total: articleScores.total,
          scoringVersion: articleScores.scoringVersion,
          rationale: articleScores.rationale,
          evaluatedAt: articleScores.evaluatedAt,
        })
        .from(articleScores)
        .innerJoin(
          rawArticles,
          eq(articleScores.rawArticleId, rawArticles.id),
        )
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .where(
          and(
            eq(sources.enabled, true),
            eq(articleScores.scoringVersion, scoringVersion),
            gte(articleScores.total, minimumScore),
          ),
        )
        .orderBy(desc(articleScores.total), desc(articleScores.evaluatedAt))
        .limit(limit);
    },
  };
}

export type RankingRepository = ReturnType<typeof createRankingRepository>;
