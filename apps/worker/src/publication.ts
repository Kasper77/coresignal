import type { PublicationCandidate, PublicationRepository } from '@coresignal/database';
import type { Logger } from 'pino';

export interface PublicationCycleSummary {
  editionDate: string;
  candidatesFound: number;
  selected: number;
  created: boolean;
  articleCount: number;
}

export function parseEditionDate(value: string): Date {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) {
    throw new Error('Edition date must use YYYY-MM-DD format.');
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Edition date is not a valid calendar date.');
  }

  return date;
}

export function selectEditionCandidates(
  candidates: PublicationCandidate[],
  maximumArticles = 5,
): PublicationCandidate[] {
  const limit = Math.min(Math.max(Math.floor(maximumArticles), 0), 5);
  const remaining = [...candidates];
  const selected: PublicationCandidate[] = [];
  const categoryCounts = new Map<string, number>();
  const sourceCounts = new Map<string, number>();

  while (remaining.length > 0 && selected.length < limit) {
    remaining.sort((left, right) => {
      const leftDiversity =
        (categoryCounts.get(left.category) ?? 0) * 2 +
        (sourceCounts.get(left.sourceId) ?? 0);
      const rightDiversity =
        (categoryCounts.get(right.category) ?? 0) * 2 +
        (sourceCounts.get(right.sourceId) ?? 0);

      if (leftDiversity !== rightDiversity) {
        return leftDiversity - rightDiversity;
      }

      if (left.score !== right.score) return right.score - left.score;

      const leftPublishedAt = left.publishedAt?.getTime() ?? 0;
      const rightPublishedAt = right.publishedAt?.getTime() ?? 0;
      if (leftPublishedAt !== rightPublishedAt) {
        return rightPublishedAt - leftPublishedAt;
      }

      return left.editorialArticleId.localeCompare(
        right.editorialArticleId,
      );
    });

    const next = remaining.shift();
    if (!next) break;

    selected.push(next);
    categoryCounts.set(
      next.category,
      (categoryCounts.get(next.category) ?? 0) + 1,
    );
    sourceCounts.set(
      next.sourceId,
      (sourceCounts.get(next.sourceId) ?? 0) + 1,
    );
  }

  return selected;
}

export async function runPublicationCycle(
  repository: PublicationRepository,
  logger: Logger,
  options: {
    editionDate?: string;
    minimumScore?: number;
    candidateLimit?: number;
    maximumArticles?: number;
  } = {},
): Promise<PublicationCycleSummary> {
  const editionDateValue =
    options.editionDate ?? new Date().toISOString().slice(0, 10);
  const editionDate = parseEditionDate(editionDateValue);
  const existing = await repository.getEdition(editionDate);

  if (existing) {
    const summary: PublicationCycleSummary = {
      editionDate: editionDateValue,
      candidatesFound: 0,
      selected: 0,
      created: false,
      articleCount: existing.articles.length,
    };
    logger.info(summary, 'Daily edition already exists; publication skipped');
    return summary;
  }

  const candidates = await repository.listCandidatesForEdition(
    options.minimumScore ?? 45,
    options.candidateLimit ?? 100,
  );
  const selected = selectEditionCandidates(
    candidates,
    options.maximumArticles ?? 5,
  );

  if (selected.length === 0) {
    const summary: PublicationCycleSummary = {
      editionDate: editionDateValue,
      candidatesFound: candidates.length,
      selected: 0,
      created: false,
      articleCount: 0,
    };
    logger.info(summary, 'No validated articles qualify for this edition');
    return summary;
  }

  const result = await repository.publishEdition(
    editionDate,
    selected.map((candidate) => candidate.editorialArticleId),
  );
  const summary: PublicationCycleSummary = {
    editionDate: editionDateValue,
    candidatesFound: candidates.length,
    selected: selected.length,
    created: result.created,
    articleCount: result.edition?.articles.length ?? 0,
  };

  logger.info(summary, 'Daily edition publication cycle completed');
  return summary;
}
