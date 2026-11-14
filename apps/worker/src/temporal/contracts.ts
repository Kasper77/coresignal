import type { IngestionSummary } from '../ingestion.js';
import type { RankingSummary } from '../ranking.js';
import type { EditorialCycleSummary } from '../editorial.js';
import type { EditorialValidationCycleSummary } from '../editorial-validation.js';
import type { PublicationCycleSummary } from '../publication.js';

export interface DailyEditionInput {
  editionDate?: string;
}

export type RankingActivitySummary = Pick<
  RankingSummary,
  'newlyScored' | 'skippedWithoutCategory' | 'candidatesReturned'
>;

export interface DailyPipelineActivities {
  ingest(): Promise<IngestionSummary>;
  rank(): Promise<RankingActivitySummary>;
  generateEditorial(): Promise<EditorialCycleSummary>;
  validateEditorial(): Promise<EditorialValidationCycleSummary>;
  publish(editionDate: string): Promise<PublicationCycleSummary>;
}

export interface DailyEditionResult {
  editionDate: string;
  ingestion: IngestionSummary;
  ranking: RankingActivitySummary;
  editorial: EditorialCycleSummary;
  validation: EditorialValidationCycleSummary;
  publication: PublicationCycleSummary;
}
