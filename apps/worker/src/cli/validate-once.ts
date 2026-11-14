import {
  createDatabase,
  createEditorialRepository,
} from '@coresignal/database';
import { DEFAULT_EDITORIAL_MODEL } from '@coresignal/editorial';
import pino from 'pino';
import { runEditorialValidationCycle } from '../editorial-validation.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  if (!apiKey) throw new Error('OPENAI_API_KEY is required.');

  const model = process.env.OPENAI_MODEL ?? DEFAULT_EDITORIAL_MODEL;
  const validatorModel = process.env.OPENAI_VALIDATION_MODEL ?? model;
  const limit = Number.parseInt(
    process.env.EDITORIAL_VALIDATION_BATCH_SIZE ?? '5',
    10,
  );
  const { client, db } = createDatabase(databaseUrl);

  try {
    const result = await runEditorialValidationCycle(
      createEditorialRepository(db),
      pino({ level: process.env.LOG_LEVEL ?? 'info' }),
      { apiKey, model, validatorModel, limit },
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
