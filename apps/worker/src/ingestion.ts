import {
  fetchAndParseFeed,
  type ParsedFeedArticle,
} from '@coresignal/ingestion';
import type { IngestionRepository } from '@coresignal/database';
import type { Logger } from 'pino';

export interface IngestionSummary {
  sources: number;
  failedSources: number;
  discovered: number;
  inserted: number;
  duplicates: number;
}

type FetchFeed = (feedUrl: string) => Promise<ParsedFeedArticle[]>;

export async function runIngestionCycle(
  repository: IngestionRepository,
  logger: Logger,
  fetchFeed: FetchFeed = fetchAndParseFeed,
): Promise<IngestionSummary> {
  const sources = await repository.listEnabledSources();
  const summary: IngestionSummary = {
    sources: sources.length,
    failedSources: 0,
    discovered: 0,
    inserted: 0,
    duplicates: 0,
  };

  for (const source of sources) {
    let articles: ParsedFeedArticle[];
    try {
      articles = await fetchFeed(source.feedUrl);
    } catch {
      // Feed errors can include credentials or private URLs. Log only source metadata.
      summary.failedSources += 1;
      logger.warn(
        { sourceId: source.id, sourceName: source.name },
        'RSS source fetch failed',
      );
      continue;
    }

    // Persistence errors fail the cycle so readiness does not report healthy
    // when discovered articles cannot be stored.
    const result = await repository.saveArticles(source.id, articles);
    summary.discovered += articles.length;
    summary.inserted += result.inserted;
    summary.duplicates += result.duplicates;

    logger.info(
      {
        sourceId: source.id,
        sourceName: source.name,
        discovered: articles.length,
        inserted: result.inserted,
        duplicates: result.duplicates,
      },
      'RSS source ingested',
    );
  }

  logger.info(summary, 'RSS ingestion cycle completed');
  return summary;
}
