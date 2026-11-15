import {
  createAiUsageRepository,
  createDatabase,
  createEditorialRepository,
} from '@coresignal/database';
import {
  DEFAULT_EDITORIAL_MODEL,
  generateEditorialDraft,
  validateEditorialDraft,
} from '@coresignal/editorial';
import pino from 'pino';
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

  const model = process.env.OPENAI_MODEL ?? DEFAULT_EDITORIAL_MODEL;
  const validatorModel = process.env.OPENAI_VALIDATION_MODEL || model;
  const budgetConfig = loadAiBudgetConfig();
  assertAiModelsPriced(budgetConfig, [model, validatorModel]);
  const limit = Number.parseInt(
    process.env.EDITORIAL_VALIDATION_BATCH_SIZE ?? '5',
    10,
  );
  const { client, db } = createDatabase(databaseUrl);

  try {
    const usageRepository = createAiUsageRepository(client);
    const result = await runEditorialValidationCycle(
      createEditorialRepository(db),
      pino({ level: process.env.LOG_LEVEL ?? 'info' }),
      {
        model,
        validatorModel,
        limit,
        validate: (input) =>
          validateEditorialDraft(input, {
            model: validatorModel,
            request: createMeteredResponsesRequest({
              apiKey,
              operation: 'validation',
              config: budgetConfig,
              repository: usageRepository,
            }),
          }),
        generate: (input) =>
          generateEditorialDraft(input, {
            model,
            request: createMeteredResponsesRequest({
              apiKey,
              operation: 'regeneration',
              config: budgetConfig,
              repository: usageRepository,
            }),
          }),
      },
    );
    console.info(
      JSON.stringify(
        {
          ...result,
          model,
          validatorModel,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
