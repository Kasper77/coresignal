import {
  createDatabase,
  createIngestionRepository,
} from '@coresignal/database';
import { approvedEditorialSources } from '../source-catalog.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    const repository = createIngestionRepository(db);
    for (const source of approvedEditorialSources) {
      await repository.addSource({
        name: source.name,
        url: source.url,
        feedUrl: source.feedUrl,
        categories: source.categories,
      });
      console.info(`Registered source: ${source.name}`);
    }
    console.info(
      `Registered/updated ${approvedEditorialSources.length} approved sources.`,
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
