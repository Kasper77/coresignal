import {
  createDatabase,
  createIngestionRepository,
} from '@coresignal/database';
import pino from 'pino';
import { runIngestionCycle } from '../ingestion.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    await runIngestionCycle(
      createIngestionRepository(db),
      pino({ level: process.env.LOG_LEVEL ?? 'info' }),
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
