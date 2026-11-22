import {
  createDatabase,
  createPublicationRepository,
} from '@coresignal/database';
import { appendFile } from 'node:fs/promises';
import pino from 'pino';
import { runPublicationCycle } from '../publication.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
    const result = await runPublicationCycle(
      createPublicationRepository(db),
      logger,
      {
        ...(process.env.EDITION_DATE?.trim()
          ? { editionDate: process.env.EDITION_DATE.trim() }
          : {}),
        minimumScore: Number.parseInt(
          process.env.RANKING_MINIMUM_SCORE ?? '45',
          10,
        ),
        maximumArticles: 5,
      },
    );

    if (process.env.GITHUB_OUTPUT) {
      await appendFile(
        process.env.GITHUB_OUTPUT,
        `new_publication=${result.created}\narticle_count=${result.articleCount}\n`,
      );
    }
    console.info(JSON.stringify(result, null, 2));
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
