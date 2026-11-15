import {
  createAiUsageRepository,
  createDatabase,
  createEditorialRepository,
} from '@coresignal/database';
import {
  DEFAULT_EDITORIAL_MODEL,
  EDITORIAL_PROMPT_VERSION,
  generateEditorialDraft,
  validateEditorialDraft,
} from '@coresignal/editorial';
import { SCORING_VERSION } from '@coresignal/ranking';
import pino from 'pino';
import { runEditorialCycle } from '../editorial.js';
import { runEditorialValidationCycle } from '../editorial-validation.js';
import {
  assertAiModelsPriced,
  createMeteredResponsesRequest,
  loadAiBudgetConfig,
} from '../ai-usage.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  if (!apiKey) throw new Error('OPENAI_API_KEY is required.');

  const canonicalUrl = process.env.EDITORIAL_SOURCE_URL;
  if (canonicalUrl) {
    const parsedSourceUrl = new URL(canonicalUrl);
    if (
      parsedSourceUrl.protocol !== 'https:' ||
      parsedSourceUrl.hostname !== 'netflixtechblog.com'
    ) {
      throw new Error(
        'EDITORIAL_SOURCE_URL must be an HTTPS Netflix TechBlog URL.',
      );
    }
  }

  const model = process.env.OPENAI_MODEL ?? DEFAULT_EDITORIAL_MODEL;
  const validatorModel = process.env.OPENAI_VALIDATION_MODEL || model;
  const budgetConfig = loadAiBudgetConfig();
  assertAiModelsPriced(budgetConfig, [model, validatorModel]);
  const { client, db } = createDatabase(databaseUrl);

  try {
    const repository = createEditorialRepository(db);
    const usageRepository = createAiUsageRepository(client);
    const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
    const generationRequest = createMeteredResponsesRequest({
      apiKey,
      operation: 'generation',
      config: budgetConfig,
      repository: usageRepository,
    });
    const validationRequest = createMeteredResponsesRequest({
      apiKey,
      operation: 'validation',
      config: budgetConfig,
      repository: usageRepository,
    });
    const regenerationRequest = createMeteredResponsesRequest({
      apiKey,
      operation: 'regeneration',
      config: budgetConfig,
      repository: usageRepository,
    });
    const generation = await runEditorialCycle(repository, logger, {
      model,
      generate: (input) =>
        generateEditorialDraft(input, { model, request: generationRequest }),
      minimumScore: Number.parseInt(
        process.env.RANKING_MINIMUM_SCORE ?? '45',
        10,
      ),
      limit: 1,
      ...(canonicalUrl ? { canonicalUrl } : {}),
    });

    const validation = await runEditorialValidationCycle(repository, logger, {
      model,
      validatorModel,
      validate: (input) =>
        validateEditorialDraft(input, {
          model: validatorModel,
          request: validationRequest,
        }),
      generate: (input) =>
        generateEditorialDraft(input, {
          model,
          request: regenerationRequest,
        }),
      limit: 1,
      ...(canonicalUrl ? { canonicalUrl } : {}),
    });

    console.info(
      JSON.stringify(
        {
          generation,
          validation,
          model,
          promptVersion: EDITORIAL_PROMPT_VERSION,
          scoringVersion: SCORING_VERSION,
        },
        null,
        2,
      ),
    );

    if (
      generation.failed > 0 ||
      generation.draftsCreated !== 1 ||
      validation.failed > 0 ||
      validation.validated !== 1
    ) {
      throw new Error(
        'Editorial preview acceptance gate failed: expected exactly one generated and independently validated draft with no generation or validation failures.',
      );
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
