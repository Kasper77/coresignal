import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Category } from '../packages/domain/src/index';
import {
  createDatabase,
  createIngestionRepository,
  createRankingRepository,
} from '../packages/database/src/index';
import { SCORING_VERSION, scoreArticle } from '../packages/ranking/src/index';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL article ranking persistence', () => {
  const testId = randomUUID();
  const sourceUrl = 'https://ranking.integration.test/source/' + testId;
  const feedUrl = 'https://ranking.integration.test/feed/' + testId + '.xml';
  const articleUrl = 'https://ranking.integration.test/articles/' + testId;
  let database: ReturnType<typeof createDatabase> | undefined;
  let sourceId: string | undefined;
  let rawArticleId: string | undefined;

  beforeAll(async () => {
    if (!databaseUrl) throw new Error('DATABASE_URL is required.');

    database = createDatabase(databaseUrl);
    const ingestion = createIngestionRepository(database.db);
    await ingestion.addSource({
      name: 'CoreSignal ranking integration source',
      url: sourceUrl,
      feedUrl,
      categories: ['distributed-systems'],
    });

    const sources = await ingestion.listEnabledSources();
    sourceId = sources.find((source) => source.feedUrl === feedUrl)?.id;
    if (!sourceId) throw new Error('Integration source was not created.');

    await ingestion.saveArticles(sourceId, [
      {
        title: 'Production authentication incident and credential rotation',
        summary:
          'A practical security postmortem covering authentication, encryption, vulnerability mitigation, and incident response.',
        canonicalUrl: articleUrl,
        publishedAt: new Date(),
        contentFingerprint: testId,
      },
    ]);

    const inserted = await database.client`
      SELECT id FROM raw_articles WHERE canonical_url = ${articleUrl}
    `;
    rawArticleId = inserted[0]?.id as string | undefined;
    if (!rawArticleId) throw new Error('Integration article was not inserted.');
  });

  afterAll(async () => {
    if (database && rawArticleId) {
      await database.client`DELETE FROM article_scores WHERE raw_article_id = ${rawArticleId}`;
      await database.client`DELETE FROM raw_articles WHERE id = ${rawArticleId}`;
    }
    if (database && sourceId) {
      await database.client`DELETE FROM sources WHERE id = ${sourceId}`;
    }
    await database?.client.end({ timeout: 5 });
  });

  it('scores an article once, persists its rationale, and upserts by article and scoring version', async () => {
    if (!database || !sourceId || !rawArticleId) {
      throw new Error('Integration test setup failed.');
    }

    const ranking = createRankingRepository(database.db);
    const unscored = await ranking.listUnscoredArticles(SCORING_VERSION, 100);
    const input = unscored.find((article) => article.id === rawArticleId);

    expect(input).toBeDefined();
    expect(input?.summary).toContain('authentication');

    const score = scoreArticle(
      { title: input!.title, summary: input!.summary ?? '' },
      'cybersecurity',
    );
    await ranking.saveScore(rawArticleId, score);

    const stillUnscored = await ranking.listUnscoredArticles(
      SCORING_VERSION,
      100,
    );
    expect(stillUnscored.some((article) => article.id === rawArticleId)).toBe(
      false,
    );

    const firstRanked = await ranking.listRankedCandidates(
      SCORING_VERSION,
      0,
      100,
    );
    const first = firstRanked.find((article) => article.id === rawArticleId);
    expect(first).toMatchObject({
      category: 'cybersecurity' satisfies Category,
      total: score.total,
      scoringVersion: SCORING_VERSION,
    });
    expect(first?.rationale).toMatchObject({
      relevance: expect.arrayContaining([
        expect.stringContaining('Category signal'),
      ]),
    });

    const updatedScore = {
      ...score,
      total: score.total === 100 ? 99 : score.total + 1,
    };
    await ranking.saveScore(rawArticleId, updatedScore);

    const afterUpsert = await database.client`
      SELECT total, scoring_version
      FROM article_scores
      WHERE raw_article_id = ${rawArticleId}
        AND scoring_version = ${SCORING_VERSION}
    `;

    expect(afterUpsert).toHaveLength(1);
    expect(afterUpsert[0]?.total).toBe(updatedScore.total);
  });
});
