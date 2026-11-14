import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../packages/database/src/client';
import { createIngestionRepository } from '../packages/database/src/ingestion-repository';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL ingestion persistence', () => {
  const databaseInstanceId = randomUUID();
  const sourceUrl = `https://coresignal.integration.test/source/${databaseInstanceId}`;
  const feedUrl = `https://coresignal.integration.test/feed/${databaseInstanceId}.xml`;
  let database: ReturnType<typeof createDatabase> | undefined;
  let sourceId: string | undefined;

  beforeAll(async () => {
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required for this test.');
    }

    database = createDatabase(databaseUrl);
    const repository = createIngestionRepository(database.db);
    await repository.addSource({
      name: 'CoreSignal integration test source',
      url: sourceUrl,
      feedUrl,
      categories: ['software-architecture'],
    });

    const registeredSources = await repository.listEnabledSources();
    sourceId = registeredSources.find(
      (source) => source.feedUrl === feedUrl,
    )?.id;

    if (!sourceId) {
      throw new Error('Integration test source was not registered.');
    }
  });

  afterAll(async () => {
    if (database && sourceId) {
      await database.client`
        DELETE FROM raw_articles WHERE source_id = ${sourceId}
      `;
      await database.client`
        DELETE FROM sources WHERE id = ${sourceId}
      `;
    }
    await database?.client.end({ timeout: 5 });
  });

  it('inserts an article once and treats the next poll as a duplicate', async () => {
    if (!database || !sourceId) {
      throw new Error('Integration test setup failed.');
    }

    const repository = createIngestionRepository(database.db);
    const article = {
      title: 'Database-backed idempotency',
      canonicalUrl: `https://coresignal.integration.test/articles/${databaseInstanceId}`,
      contentFingerprint: 'b'.repeat(64),
      publishedAt: new Date('2026-11-10T09:00:00.000Z'),
    };

    const firstInsert = await repository.saveArticles(sourceId, [article]);
    const repeatedInsert = await repository.saveArticles(sourceId, [article]);

    expect(firstInsert).toEqual({ inserted: 1, duplicates: 0 });
    expect(repeatedInsert).toEqual({ inserted: 0, duplicates: 1 });

    const stored = await database.client`
      SELECT source_id, title, canonical_url
      FROM raw_articles
      WHERE canonical_url = ${article.canonicalUrl}
    `;

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      source_id: sourceId,
      title: article.title,
      canonical_url: article.canonicalUrl,
    });
  });
});
