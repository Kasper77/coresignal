import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDatabase,
  createEditorialRepository,
  createIngestionRepository,
  createRankingRepository,
} from '../packages/database/src/index';
import type { GeneratedEditorialContent } from '../packages/domain/src/index';
import { SCORING_VERSION, scoreArticle } from '../packages/ranking/src/index';
import {
  EDITORIAL_PROMPT_VERSION,
  EDITORIAL_VALIDATION_PROMPT_VERSION,
} from '../packages/editorial/src/index';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL editorial persistence', () => {
  const testId = randomUUID();
  const sourceUrl = `https://editorial.integration.test/source/${testId}`;
  const feedUrl = `https://editorial.integration.test/feed/${testId}.xml`;
  const articleUrl = `https://editorial.integration.test/articles/${testId}`;
  let database: ReturnType<typeof createDatabase> | undefined;
  let sourceId: string | undefined;
  let rawArticleId: string | undefined;

  const summary = [
    'Distributed systems need predictable recovery procedures when replication lag threatens availability. ',
    'The engineering team measured recovery time during controlled failover exercises and recorded the operational lessons. ',
    'A regional outage showed that delayed replication increased recovery time for customer-facing services. ',
    'Engineers reduced the impact by monitoring replication lag, testing failover, and rehearsing recovery procedures. ',
    'The review recommends measuring recovery time, defining service ownership, and documenting decisions after each incident. ',
    'Teams should alert on sustained replication lag before it affects customer requests. ',
    'They should test failover during maintenance windows and record the result for service owners. ',
    'Clear recovery steps help the next on-call engineer act without guessing. ',
    'The team also identified service dependencies that were missing from operational dashboards. ',
    'A dependency map helped engineers find ownership gaps during the next game day exercise. ',
    'The article describes the incident review, the operational changes, and the lessons from the exercise.',
  ].join('');

  const draft: Omit<GeneratedEditorialContent, 'model' | 'promptVersion'> & {
    model: string;
    promptVersion: string;
  } = {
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
        evidenceQuote: 'monitoring replication lag testing',
      },
      {
        insight: 'Ownership gaps make recovery harder.',
        explanation:
          'The dependency map exposed services without clear ownership during a game day exercise.',
        evidenceQuote: 'dependency map helped engineers find',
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
        evidenceQuote: 'dependency map helped engineers find',
      },
    ],
    originalSource: {
      title: 'Recovery lessons from a regional outage',
      publisher: 'CoreSignal Editorial Integration Test',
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
      name: 'CoreSignal editorial integration source',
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
  });

  afterAll(async () => {
    if (database && rawArticleId) {
      await database.client`DELETE FROM editorial_evaluations WHERE raw_article_id = ${rawArticleId}`;
      await database.client`DELETE FROM editorial_articles WHERE raw_article_id = ${rawArticleId}`;
      await database.client`DELETE FROM article_scores WHERE raw_article_id = ${rawArticleId}`;
      await database.client`DELETE FROM raw_articles WHERE id = ${rawArticleId}`;
    }
    if (database && sourceId) {
      await database.client`DELETE FROM sources WHERE id = ${sourceId}`;
    }
    await database?.client.end({ timeout: 5 });
  });

  it('fills a batch slot past higher-ranked short summaries', async () => {
    if (!database || !rawArticleId || !sourceId)
      throw new Error('Missing fixture');
    const ranking = createRankingRepository(database.db);
    const score = scoreArticle(
      { title: 'Replication', summary },
      'distributed-systems',
    );
    const scoringVersion = randomUUID();
    await ranking.saveScore(rawArticleId, {
      ...score,
      scoringVersion,
      total: 50,
    });
    const [short] = await database.client`
      INSERT INTO raw_articles (source_id, canonical_url, title, feed_summary, published_at, content_fingerprint)
      VALUES (${sourceId}, ${articleUrl + '/short'}, 'Short', repeat('word  ', 99), now(), ${randomUUID()})
      RETURNING id`;
    const shortId = short!.id as string;
    try {
      await ranking.saveScore(shortId, { ...score, scoringVersion, total: 90 });
      const candidates = await createEditorialRepository(
        database.db,
      ).listCandidatesWithoutDraft(
        EDITORIAL_PROMPT_VERSION,
        scoringVersion,
        30,
        1,
      );
      expect(candidates.map((item) => item.id)).toEqual([rawArticleId]);
      await database.client`UPDATE raw_articles SET feed_summary = repeat('word  ',100) WHERE id = ${shortId}`;
      const boundary = await createEditorialRepository(
        database.db,
      ).listCandidatesWithoutDraft(
        EDITORIAL_PROMPT_VERSION,
        scoringVersion,
        30,
        1,
      );
      expect(boundary.map((item) => item.id)).toEqual([shortId]);
    } finally {
      await database.client`DELETE FROM article_scores WHERE scoring_version = ${scoringVersion}`;
      await database.client`DELETE FROM raw_articles WHERE id = ${shortId}`;
    }
  });

  it('retrieves a ranked article, persists one draft, and suppresses duplicate drafts', async () => {
    if (!database || !rawArticleId) {
      throw new Error('Integration test setup failed.');
    }

    const editorial = createEditorialRepository(database.db);
    const candidates = await editorial.listCandidatesWithoutDraft(
      EDITORIAL_PROMPT_VERSION,
      SCORING_VERSION,
      0,
      1000,
    );
    const candidate = candidates.find((item) => item.id === rawArticleId);

    expect(candidate).toMatchObject({
      id: rawArticleId,
      title: 'Measuring replication lag and recovery in distributed systems',
      category: 'distributed-systems',
    });
    expect(candidate?.summary).toContain('replication lag');

    const exactCandidates = await editorial.listCandidatesWithoutDraft(
      EDITORIAL_PROMPT_VERSION,
      SCORING_VERSION,
      0,
      1000,
      articleUrl,
    );
    expect(exactCandidates.map((item) => item.id)).toEqual([rawArticleId]);
    const wrongUrlCandidates = await editorial.listCandidatesWithoutDraft(
      EDITORIAL_PROMPT_VERSION,
      SCORING_VERSION,
      0,
      1000,
      'https://editorial.integration.test/not-this-article',
    );
    expect(wrongUrlCandidates).toHaveLength(0);

    const firstSave = await editorial.saveDraft({
      ...draft,
      rawArticleId,
    });
    const duplicateSave = await editorial.saveDraft({
      ...draft,
      rawArticleId,
    });

    expect(firstSave).toMatchObject({
      rawArticleId,
      status: 'draft',
    });
    expect(duplicateSave).toBeNull();

    const stored = await database.client`
      SELECT headline, status, prompt_version, model
      FROM editorial_articles
      WHERE raw_article_id = ${rawArticleId}
        AND prompt_version = ${EDITORIAL_PROMPT_VERSION}
    `;

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      headline: draft.headline,
      status: 'draft',
      prompt_version: EDITORIAL_PROMPT_VERSION,
      model: 'test-model',
    });

    const afterSave = await editorial.listCandidatesWithoutDraft(
      EDITORIAL_PROMPT_VERSION,
      SCORING_VERSION,
      0,
      1000,
    );
    expect(afterSave.some((item) => item.id === rawArticleId)).toBe(false);

    const exactPending = await editorial.listDraftsPendingValidation(
      10,
      articleUrl,
    );
    expect(exactPending.map((item) => item.rawArticleId)).toEqual([
      rawArticleId,
    ]);
    expect(
      await editorial.listDraftsPendingValidation(
        10,
        'https://example.com/not-this-article',
      ),
    ).toHaveLength(0);

    const pendingValidation = await editorial.listDraftsPendingValidation(10);
    const pending = pendingValidation.find(
      (item) => item.rawArticleId === rawArticleId,
    );
    expect(pending).toMatchObject({
      editorialArticleId: firstSave?.id,
      validationAttempts: 0,
    });

    const initialReasons = {
      attempt: 1,
      summary: 'A reviewer found a claim requiring correction.',
      issues: [
        {
          code: 'UNSUPPORTED_CLAIM',
          section: 'bigIdea',
          itemIndex: 0,
          message: 'The source does not support the causal statement.',
        },
      ],
    };
    const retrySaved = await editorial.saveRetryDraft({
      editorialArticleId: firstSave!.id,
      rawArticleId,
      draft,
      reasons: initialReasons,
      validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    expect(retrySaved).toBe(true);

    const pendingAfterRetry = await editorial.listDraftsPendingValidation(10);
    expect(
      pendingAfterRetry.find((item) => item.rawArticleId === rawArticleId),
    ).toMatchObject({ validationAttempts: 1 });

    const completed = await editorial.completeValidation({
      editorialArticleId: firstSave!.id,
      rawArticleId,
      passed: true,
      reasons: {
        attempt: 2,
        summary: 'The revised draft passed validation.',
        issues: [],
      },
      validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    expect(completed).toBe(true);

    const duplicateCompletion = await editorial.completeValidation({
      editorialArticleId: firstSave!.id,
      rawArticleId,
      passed: true,
      reasons: { attempt: 2, issues: [] },
      validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    expect(duplicateCompletion).toBe(false);

    const finalState = await database.client`
      SELECT status, validation_attempts
      FROM editorial_articles
      WHERE id = ${firstSave!.id}
    `;
    expect(finalState[0]).toMatchObject({
      status: 'validated',
      validation_attempts: 1,
    });

    const evaluations = await database.client`
      SELECT passed, prompt_version
      FROM editorial_evaluations
      WHERE raw_article_id = ${rawArticleId}
      ORDER BY evaluated_at ASC
    `;
    expect(evaluations).toHaveLength(2);
    expect(evaluations[0]).toMatchObject({
      passed: false,
      prompt_version: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    expect(evaluations[1]).toMatchObject({
      passed: true,
      prompt_version: EDITORIAL_VALIDATION_PROMPT_VERSION,
    });
    expect(await editorial.listDraftsPendingValidation(10)).toHaveLength(0);
  });
});
