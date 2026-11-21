import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createArticleBriefingRepository,
  createDatabase,
  createEditorialRepository,
  createIngestionRepository,
  createPublicationRepository,
  createRankingRepository,
} from '../packages/database/src/index';
import type { GeneratedEditorialContent } from '../packages/domain/src/index';
import {
  EDITORIAL_PROMPT_VERSION,
  EDITORIAL_VALIDATION_PROMPT_VERSION,
} from '../packages/editorial/src/index';
import { scoreArticle } from '../packages/ranking/src/index';
import type { Logger } from 'pino';
import { runPublicationCycle } from '../apps/worker/src/publication';
import {
  getPublishedArticle,
  getPublishedArticleBriefing,
} from '../apps/web/src/lib/publication';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL daily publication', () => {
  const testId = randomUUID();
  const sourceUrl = 'https://publication.integration.test/source/' + testId;
  const feedUrl =
    'https://publication.integration.test/feed/' + testId + '.xml';
  const articleUrl = 'https://publication.integration.test/articles/' + testId;
  const testDay = new Date(
    Date.UTC(
      2000 + (Number.parseInt(testId.slice(0, 2), 16) % 100),
      Number.parseInt(testId.slice(2, 4), 16) % 12,
      (Number.parseInt(testId.slice(4, 6), 16) % 27) + 1,
    ),
  );
  const summary = [
    'Distributed systems need predictable recovery procedures when replication lag threatens availability. ',
    'The engineering team measured recovery time during controlled failover exercises and recorded operational lessons. ',
    'A regional outage showed delayed replication increased recovery time for customer-facing services. ',
    'Engineers reduced impact by monitoring replication lag and rehearsing recovery procedures. ',
    'The review recommends defining service ownership and documenting recovery steps for on-call engineers. ',
    'Teams should alert on sustained replication lag before customer requests are affected. ',
    'They should test failover during maintenance windows and record results for service owners. ',
    'Clear service ownership lets on-call engineers follow documented recovery procedures. ',
    'The source explains how dependency maps reveal services without an operational owner. ',
    'The team used its next game day to identify gaps in the recovery plan. ',
    'These exercises made service dependencies and recovery actions easier to understand. ',
  ].join('');

  let database: ReturnType<typeof createDatabase> | undefined;
  let sourceId: string | undefined;
  let rawArticleId: string | undefined;
  let editorialArticleId: string | undefined;

  const draft: GeneratedEditorialContent = {
    headline: 'Making recovery measurable before the next outage',
    category: 'distributed-systems',
    bigIdea:
      'Recovery becomes predictable when teams measure it, rehearse it, and assign clear ownership before an incident occurs.',
    whyItMatters:
      'A system can operate normally for months and still recover poorly when a regional failure occurs. The source describes how a team used exercises, monitoring, and clearer operational ownership to reduce uncertainty. These practices give engineers concrete evidence about whether their recovery process works.',
    keyInsights: [
      {
        insight: 'Recovery needs to be measured.',
        explanation:
          'The team recorded recovery time during failover exercises and used those results to identify operational weaknesses.',
        evidenceQuote: 'measured recovery time during',
      },
      {
        insight: 'Replication lag is an operational signal.',
        explanation:
          'Monitoring sustained lag gives engineers an opportunity to respond before customer requests are affected.',
        evidenceQuote: 'monitoring replication lag and',
      },
      {
        insight: 'Ownership gaps make recovery harder.',
        explanation:
          'The dependency map exposed services without clear ownership during a game day exercise.',
        evidenceQuote: 'dependency maps reveal services',
      },
    ],
    practicalTakeaways: [
      {
        action: 'Measure recovery time during failover exercises.',
        rationale:
          'The source describes how controlled exercises gave the team evidence about its ability to recover.',
        evidenceQuote: 'measured recovery time during',
      },
      {
        action: 'Alert on sustained replication lag.',
        rationale:
          'The team recommends identifying growing lag before it affects customer requests.',
        evidenceQuote: 'alert on sustained replication lag',
      },
      {
        action: 'Map service dependencies and assign owners.',
        rationale:
          'The dependency map helped the team identify missing ownership for critical services.',
        evidenceQuote: 'dependency maps reveal services',
      },
    ],
    originalSource: {
      title: 'Recovery lessons from a regional outage',
      publisher: 'CoreSignal Publication Integration Test',
      url: articleUrl,
    },
    wordCount: 160,
    readingTimeMinutes: 1,
    model: 'test-model',
    promptVersion: EDITORIAL_PROMPT_VERSION,
  };

  beforeAll(async () => {
    if (!databaseUrl) throw new Error('DATABASE_URL is required.');

    database = createDatabase(databaseUrl);
    const ingestion = createIngestionRepository(database.db);
    await ingestion.addSource({
      name: 'CoreSignal publication integration source',
      url: sourceUrl,
      feedUrl,
      categories: ['distributed-systems'],
    });

    const sources = await ingestion.listEnabledSources();
    sourceId = sources.find((source) => source.feedUrl === feedUrl)?.id;
    if (!sourceId) throw new Error('Integration source was not created.');

    await ingestion.saveArticles(sourceId, [
      {
        title: 'Measuring replication lag and recovery in distributed systems',
        summary,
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

    const ranking = createRankingRepository(database.db);
    await ranking.saveScore(
      rawArticleId,
      scoreArticle(
        {
          title:
            'Measuring replication lag and recovery in distributed systems',
          summary,
        },
        'distributed-systems',
      ),
    );

    const editorial = createEditorialRepository(database.db);
    const saved = await editorial.saveDraft({
      ...draft,
      rawArticleId,
    });
    editorialArticleId = saved?.id;
    if (!editorialArticleId) {
      throw new Error('Integration editorial draft was not created.');
    }

    const validated = await editorial.completeValidation({
      editorialArticleId,
      rawArticleId,
      passed: true,
      reasons: {
        attempt: 1,
        summary: 'The integration draft passed validation.',
        issues: [],
      },
      validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    if (!validated) throw new Error('Integration draft was not validated.');
  });

  afterAll(async () => {
    if (database && editorialArticleId) {
      await database.client`
        DELETE FROM publications
        WHERE editorial_article_id = ${editorialArticleId}
      `;
    }
    if (database && rawArticleId) {
      await database.client`
        DELETE FROM editorial_evaluations
        WHERE raw_article_id = ${rawArticleId}
      `;
      await database.client`
        DELETE FROM editorial_articles
        WHERE raw_article_id = ${rawArticleId}
      `;
      await database.client`
        DELETE FROM article_scores
        WHERE raw_article_id = ${rawArticleId}
      `;
      await database.client`
        DELETE FROM raw_articles WHERE id = ${rawArticleId}
      `;
    }
    if (database && sourceId) {
      await database.client`DELETE FROM sources WHERE id = ${sourceId}`;
    }
    await database?.client.end({ timeout: 5 });
  });

  it('publishes a validated article independently of the briefing lifecycle', async () => {
    if (!database || !editorialArticleId) {
      throw new Error('Integration test setup failed.');
    }

    const publication = createPublicationRepository(database.db);
    const briefings = createArticleBriefingRepository(database.db);
    const record = await briefings.createPendingBriefing(editorialArticleId);
    if (!record) throw new Error('Briefing claim failed.');
    expect(
      await briefings.createPendingBriefing(editorialArticleId),
    ).toBeNull();
    const candidates = await publication.listCandidatesForEdition(0, 20);

    expect(
      candidates.find((item) => item.editorialArticleId === editorialArticleId),
    ).toMatchObject({
      editorialArticleId,
      category: 'distributed-systems',
    });

    const logger = {
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
    } as unknown as Logger;
    const editionDate = testDay.toISOString().slice(0, 10);
    const first = await runPublicationCycle(publication, logger, {
      editionDate,
      minimumScore: 0,
      candidateLimit: 20,
    });
    expect(first).toMatchObject({
      editionDate,
      candidatesFound: expect.any(Number),
      selected: 1,
      created: true,
      articleCount: 1,
    });

    const edition = await publication.getEdition(testDay);
    expect(edition?.articles).toHaveLength(1);
    expect(edition?.articles[0]).toMatchObject({
      id: editorialArticleId,
      headline: draft.headline,
      position: 1,
      originalSource: draft.originalSource,
    });

    const repeated = await runPublicationCycle(publication, logger, {
      editionDate,
      minimumScore: 0,
      candidateLimit: 20,
    });
    expect(repeated.created).toBe(false);
    expect(repeated.articleCount).toBe(1);

    const latest = await publication.getLatestEdition();
    expect(latest?.articles[0]?.id).toBe(editorialArticleId);

    const publicArticle =
      await publication.getPublishedArticle(editorialArticleId);
    expect(publicArticle).toMatchObject({
      id: editorialArticleId,
      headline: draft.headline,
      canonicalUrl: articleUrl,
      sourceName: 'CoreSignal publication integration source',
    });

    const storedStatus = await database.client`
      SELECT status FROM editorial_articles WHERE id = ${editorialArticleId}
    `;
    expect(storedStatus[0]?.status).toBe('published');

    const publishedRows = await database.client`
      SELECT position, edition_date
      FROM publications
      WHERE editorial_article_id = ${editorialArticleId}
    `;
    expect(publishedRows).toHaveLength(1);
    expect(publishedRows[0]?.position).toBe(1);
    expect(
      new Date(publishedRows[0]?.edition_date as string).toISOString(),
    ).toBe(testDay.toISOString());

    expect(await publication.listEditionDates(10)).toContainEqual(testDay);

    vi.stubEnv('R2_PUBLIC_BASE_URL', 'https://media.example.test/cdn');
    try {
      expect(await getPublishedArticleBriefing(editorialArticleId)).toBeNull();
      const provider = 'test-shotstack-' + testId;
      const storyboard = { durationSeconds: 22 };
      const objectKey = `briefings/${record.id}.mp4`;
      const readyAt = new Date();

      expect(
        await briefings.markRendering(
          record.id,
          provider,
          'render-id',
          storyboard,
        ),
      ).toBe(true);
      expect(await briefings.findRendering(provider)).toMatchObject({
        id: record.id,
        providerRenderId: 'render-id',
        storyboard,
      });
      expect(await getPublishedArticleBriefing(editorialArticleId)).toBeNull();

      const ready = { id: record.id, objectKey, durationSeconds: 22, readyAt };
      expect(await briefings.markReady(ready)).toBe(true);
      expect(await briefings.markReady(ready)).toBe(false);
      expect(
        await briefings.markFailed(record.id, 'rendering', 'LATE_FAILURE'),
      ).toBe(false);
      const expiryTime = readyAt.getTime() + 60 * 86_400_000;
      expect(await getPublishedArticleBriefing(editorialArticleId)).toEqual({
        playbackUrl: `https://media.example.test/cdn/${objectKey}`,
        durationSeconds: 22,
        expiresAtMs: expiryTime,
      });
      expect(
        await briefings.listExpired(provider, new Date(expiryTime - 1)),
      ).toEqual([]);
      expect(
        await briefings.listExpired(provider, new Date(expiryTime)),
      ).toEqual([{ id: record.id, objectKey }]);
      expect(
        await briefings.markExpired(
          record.id,
          objectKey,
          new Date(expiryTime - 1),
        ),
      ).toBe(false);

      vi.stubEnv('R2_PUBLIC_BASE_URL', 'malformed');
      expect(await getPublishedArticleBriefing(editorialArticleId)).toBeNull();
      vi.stubEnv('R2_PUBLIC_BASE_URL', 'https://media.example.test/cdn');
      await database.client`
        UPDATE article_briefings
        SET expires_at = now() - interval '1 second'
        WHERE id = ${record.id}
      `;
      expect(await getPublishedArticleBriefing(editorialArticleId)).toBeNull();
      expect(
        await briefings.markExpired(record.id, objectKey, new Date()),
      ).toBe(true);
      expect(await getPublishedArticleBriefing(editorialArticleId)).toBeNull();
      expect(await getPublishedArticle(editorialArticleId)).toMatchObject({
        headline: draft.headline,
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
