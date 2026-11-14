import {
  createDatabase,
  createEditorialRepository,
} from '@coresignal/database';
import {
  DEFAULT_EDITORIAL_MODEL,
  EDITORIAL_PROMPT_VERSION,
} from '@coresignal/editorial';
import { SCORING_VERSION } from '@coresignal/ranking';
import pino from 'pino';
import { runEditorialCycle } from '../editorial.js';
import { runEditorialValidationCycle } from '../editorial-validation.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  if (!apiKey) throw new Error('OPENAI_API_KEY is required.');

  const model = process.env.OPENAI_MODEL ?? DEFAULT_EDITORIAL_MODEL;
  const { client, db } = createDatabase(databaseUrl);

  try {
    const repository = createEditorialRepository(db);
    const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
    const generation = await runEditorialCycle(
      repository,
      logger,
      {
        apiKey,
        model,
        minimumScore: Number.parseInt(
          process.env.RANKING_MINIMUM_SCORE ?? '45',
          10,
        ),
        limit: Number.parseInt(process.env.EDITORIAL_BATCH_SIZE ?? '5', 10),
      },
    );

    const validation = await runEditorialValidationCycle(repository, logger, {
      apiKey,
      model,
      validatorModel: process.env.OPENAI_VALIDATION_MODEL ?? model,
      limit: Number.parseInt(
        process.env.EDITORIAL_VALIDATION_BATCH_SIZE ??
          process.env.EDITORIAL_BATCH_SIZE ??
          '5',
        10,
      ),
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
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
