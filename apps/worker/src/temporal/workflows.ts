import { proxyActivities } from '@temporalio/workflow';
import type {
  DailyEditionInput,
  DailyEditionResult,
  DailyPipelineActivities,
} from './contracts.js';

const ingestionActivities = proxyActivities<
  Pick<DailyPipelineActivities, 'ingest' | 'rank'>
>({
  startToCloseTimeout: '30 minutes',
  scheduleToCloseTimeout: '2 hours',
  retry: {
    initialInterval: '10 seconds',
    backoffCoefficient: 2,
    maximumInterval: '5 minutes',
    maximumAttempts: 3,
  },
});

const editorialActivities = proxyActivities<
  Pick<DailyPipelineActivities, 'generateEditorial' | 'validateEditorial'>
>({
  startToCloseTimeout: '45 minutes',
  scheduleToCloseTimeout: '3 hours',
  retry: {
    initialInterval: '30 seconds',
    backoffCoefficient: 2,
    maximumInterval: '5 minutes',
    maximumAttempts: 3,
  },
});

const publicationActivities = proxyActivities<
  Pick<DailyPipelineActivities, 'publish'>
>({
  startToCloseTimeout: '5 minutes',
  scheduleToCloseTimeout: '30 minutes',
  retry: {
    initialInterval: '10 seconds',
    backoffCoefficient: 2,
    maximumInterval: '2 minutes',
    maximumAttempts: 5,
  },
});

function resolveEditionDate(value?: string): string {
  const editionDate = value ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(editionDate)) {
    throw new Error('Edition date must use YYYY-MM-DD format.');
  }

  const parsed = new Date(`${editionDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== editionDate
  ) {
    throw new Error('Edition date is not a valid calendar date.');
  }

  return editionDate;
}

/**
 * Runs each stage as a separate Temporal Activity. Activity retries are safe
 * because the underlying ingestion, scoring, editorial, and publication
 * operations use database uniqueness constraints or idempotent upserts.
 */
export async function dailyEditionWorkflow(
  input: DailyEditionInput = {},
): Promise<DailyEditionResult> {
  const editionDate = resolveEditionDate(input.editionDate);
  const ingestion = await ingestionActivities.ingest();
  const ranking = await ingestionActivities.rank();
  const editorial = await editorialActivities.generateEditorial();
  const validation = await editorialActivities.validateEditorial();
  const publication = await publicationActivities.publish(editionDate);

  return {
    editionDate,
    ingestion,
    ranking,
    editorial,
    validation,
    publication,
  };
}
