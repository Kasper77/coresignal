import type {
  EditorialRepository,
  IngestionRepository,
  PublicationRepository,
  RankingRepository,
} from '@coresignal/database';
import type { Logger } from 'pino';
import { runIngestionCycle } from '../ingestion.js';
import { runRankingCycle } from '../ranking.js';
import { runEditorialCycle } from '../editorial.js';
import { runEditorialValidationCycle } from '../editorial-validation.js';
import { runPublicationCycle } from '../publication.js';
import type { DailyPipelineActivities } from './contracts.js';
import type {
  WorkerActivityName,
  WorkerMetrics,
} from '../observability/metrics.js';

export interface DailyPipelineRepositories {
  ingestion: IngestionRepository;
  ranking: RankingRepository;
  editorial: EditorialRepository;
  publication: PublicationRepository;
}

export interface DailyPipelineActivityConfig {
  apiKey: string;
  model: string;
  validatorModel: string;
  minimumScore: number;
  editorialBatchSize: number;
  validationBatchSize: number;
}

export function createDailyPipelineActivities(
  repositories: DailyPipelineRepositories,
  logger: Logger,
  config: DailyPipelineActivityConfig,
  metrics?: WorkerMetrics,
): DailyPipelineActivities {
  const measure = <T>(
    activity: WorkerActivityName,
    operation: () => Promise<T>,
  ): Promise<T> =>
    metrics ? metrics.measureActivity(activity, operation) : operation();

  return {
    ingest: () =>
      measure('ingest', () =>
        runIngestionCycle(repositories.ingestion, logger),
      ),

    rank: () =>
      measure('rank', async () => {
        const result = await runRankingCycle(repositories.ranking, logger, {
          minimumScore: config.minimumScore,
        });

        return {
          newlyScored: result.newlyScored,
          skippedWithoutCategory: result.skippedWithoutCategory,
          candidatesReturned: result.candidatesReturned,
        };
      }),

    generateEditorial: () =>
      measure('generate_editorial', () =>
        runEditorialCycle(repositories.editorial, logger, {
          apiKey: config.apiKey,
          model: config.model,
          minimumScore: config.minimumScore,
          limit: config.editorialBatchSize,
        }),
      ),

    validateEditorial: () =>
      measure('validate_editorial', () =>
        runEditorialValidationCycle(repositories.editorial, logger, {
          apiKey: config.apiKey,
          model: config.model,
          validatorModel: config.validatorModel,
          limit: config.validationBatchSize,
        }),
      ),

    publish: (editionDate) =>
      measure('publish', () =>
        runPublicationCycle(repositories.publication, logger, {
          editionDate,
          minimumScore: config.minimumScore,
          maximumArticles: 5,
        }),
      ),
  };
}
