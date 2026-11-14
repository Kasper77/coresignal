import type { RankingRepository } from '@coresignal/database';
import {
  SCORING_VERSION,
  rankArticle,
  selectCandidates,
  type ArticleScore,
  type RankedCandidate,
  type ScoreRationale,
} from '@coresignal/ranking';
import type { Logger } from 'pino';

export interface RankingSummary {
  newlyScored: number;
  skippedWithoutCategory: number;
  candidatesReturned: number;
}

export async function runRankingCycle(
  repository: RankingRepository,
  logger: Logger,
  options: {
    batchSize?: number;
    minimumScore?: number;
    candidateLimit?: number;
    maxArticles?: number;
  } = {},
): Promise<RankingSummary & { candidates: RankedCandidate[] }> {
  const batchSize = options.batchSize ?? 200;
  const minimumScore = options.minimumScore ?? 45;
  const candidateLimit = options.candidateLimit ?? 20;
  const maxArticles = options.maxArticles ?? 5000;

  let newlyScored = 0;
  let skippedWithoutCategory = 0;

  // Continue in bounded batches so a one-shot run processes the full backlog.
  while (newlyScored + skippedWithoutCategory < maxArticles) {
    const remaining = maxArticles - newlyScored - skippedWithoutCategory;
    const batch = await repository.listUnscoredArticles(
      SCORING_VERSION,
      Math.min(batchSize, remaining),
    );
    if (batch.length === 0) break;

    for (const article of batch) {
      if (article.categories.length === 0) {
        skippedWithoutCategory += 1;
        logger.warn(
          { articleId: article.id, sourceId: article.sourceId },
          'Article skipped because its source has no editorial category',
        );
        continue;
      }

      const ranked = rankArticle({
        id: article.id,
        sourceId: article.sourceId,
        sourceName: article.sourceName,
        categories: article.categories,
        title: article.title,
        canonicalUrl: article.canonicalUrl,
        contentFingerprint: article.contentFingerprint,
        ...(article.summary ? { summary: article.summary } : {}),
        ...(article.author ? { author: article.author } : {}),
        ...(article.publishedAt ? { publishedAt: article.publishedAt } : {}),
      });

      await repository.saveScore(article.id, ranked.score);
      newlyScored += 1;
    }

    if (batch.length < Math.min(batchSize, remaining)) break;
  }

  const rows = await repository.listRankedCandidates(
    SCORING_VERSION,
    minimumScore,
    500,
  );

  const candidates = rows.map((row) => {
    const score: ArticleScore = {
      category: row.category,
      relevance: row.relevance,
      practicalApplicability: row.practicalApplicability,
      novelty: row.novelty,
      technicalDepth: row.technicalDepth,
      industryImpact: row.industryImpact,
      total: row.total,
      scoringVersion: row.scoringVersion,
      rationale: row.rationale as ScoreRationale,
    };

    const candidate: RankedCandidate = {
      id: row.id,
      sourceId: row.sourceId,
      sourceName: row.sourceName,
      categories: row.categories,
      title: row.title,
      canonicalUrl: row.canonicalUrl,
      contentFingerprint: row.contentFingerprint,
      score,
    };

    if (row.summary) candidate.summary = row.summary;
    if (row.author) candidate.author = row.author;
    if (row.publishedAt) candidate.publishedAt = row.publishedAt;

    return candidate;
  });

  const selected = selectCandidates(candidates, {
    limit: candidateLimit,
    minimumScore,
    maxPerSource: 2,
    maxPerCategory: 3,
  });

  const summary: RankingSummary = {
    newlyScored,
    skippedWithoutCategory,
    candidatesReturned: selected.length,
  };

  logger.info(summary, 'Article ranking cycle completed');
  return { ...summary, candidates: selected };
}
