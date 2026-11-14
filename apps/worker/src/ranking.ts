import type { Category } from '@coresignal/domain';
import type { RankingRepository } from '@coresignal/database';
import {
  SCORING_VERSION,
  scoreArticle,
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
  } = {},
): Promise<RankingSummary & { candidates: RankedCandidate[] }> {
  const batchSize = options.batchSize ?? 200;
  const minimumScore = options.minimumScore ?? 45;
  const candidateLimit = options.candidateLimit ?? 5;

  const unscored = await repository.listUnscoredArticles(
    SCORING_VERSION,
    batchSize,
  );

  let newlyScored = 0;
  let skippedWithoutCategory = 0;

  for (const article of unscored) {
    const category = article.categories[0] as Category | undefined;
    if (!category) {
      skippedWithoutCategory += 1;
      logger.warn(
        { articleId: article.id, sourceId: article.sourceId },
        'Article skipped because its source has no editorial category',
      );
      continue;
    }

    const score = scoreArticle(
      article.summary
        ? { title: article.title, summary: article.summary }
        : { title: article.title },
      category,
    );

    await repository.saveScore(article.id, score);
    newlyScored += 1;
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
