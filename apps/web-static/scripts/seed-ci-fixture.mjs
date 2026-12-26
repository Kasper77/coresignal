import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

if (process.env.CI !== 'true') {
  throw new Error('The static-export fixture may only run in CI.');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    'A DATABASE_URL is required to seed the static-export CI fixture.',
  );
}

const sql = postgres(databaseUrl, {
  prepare: false,
  max: 1,
  connect_timeout: 10,
});

try {
  const [categoryRow] = await sql`
    SELECT unnest(enum_range(NULL::category))::text AS category
    LIMIT 1
  `;
  const category = categoryRow?.category;
  if (!category) {
    throw new Error('The category enum has no values for the CI fixture.');
  }

  for (const { position, headline, day } of [
    { position: 1, headline: 'Static export build fixture', day: '2000-01-01' },
    {
      position: -1,
      headline: 'Standalone article CI fixture',
      day: '2000-01-02',
    },
  ]) {
    const sourceId = randomUUID();
    const rawArticleId = randomUUID();
    const editorialArticleId = randomUUID();
    const editionDate = new Date(day + 'T00:00:00.000Z');
    const sourceUrl = `https://example.com/ci/${sourceId}`;
    const articleUrl = `https://example.com/ci/article/${rawArticleId}`;

    await sql.begin(async (transaction) => {
      await transaction`
      INSERT INTO sources (id, name, url, categories)
      VALUES (
        ${sourceId},
        'CoreSignal CI fixture',
        ${sourceUrl},
        ARRAY[${category}::category]
      )
    `;

      await transaction`
      INSERT INTO raw_articles (
        id,
        source_id,
        canonical_url,
        title,
        content_fingerprint
      )
      VALUES (
        ${rawArticleId},
        ${sourceId},
        ${articleUrl},
        'Static export build fixture',
        ${`coresignal-static-export-${rawArticleId}`}
      )
    `;

      await transaction`
      INSERT INTO editorial_articles (
        id,
        raw_article_id,
        headline,
        category,
        big_idea,
        why_it_matters,
        key_insights,
        practical_takeaways,
        original_source,
        word_count,
        reading_time_minutes,
        prompt_version,
        model,
        status
      )
      VALUES (
        ${editorialArticleId},
        ${rawArticleId},
        ${headline},
        ${category}::category,
        'Published content drives static route generation.',
        'The CI build exercises generated article and edition routes.',
        ${JSON.stringify([
          {
            insight: 'Static routes use published content.',
            explanation: 'Seeded only in ephemeral CI.',
          },
        ])}::jsonb,
        ${JSON.stringify([
          {
            action: 'Verify generated article and edition pages.',
            rationale: 'Covers the static export pipeline.',
          },
        ])}::jsonb,
        ${JSON.stringify({
          title: 'CoreSignal static export CI fixture',
          publisher: 'CoreSignal',
          author: 'CI',
          url: articleUrl,
        })}::jsonb,
        40,
        1,
        'ci-static-export-fixture-v1',
        'ci-fixture',
        'published'
      )
    `;

      await transaction`
      INSERT INTO publications (editorial_article_id, edition_date, position)
      VALUES (${editorialArticleId}, ${editionDate}, ${position})
    `;
    });
  }
  console.info('Seeded temporary daily and standalone fixtures.');
  for (const tag of ['mit-tech-review', 'ai-frontier']) {
    await sql`INSERT INTO weekly_editions (editorial_tag, edition_date, items)
      VALUES (${tag}, '2000-01-07', ${sql.json([{ title: 'Weekly fixture title', category: 'ai-ml', sourceUrl: 'https://example.com/fixture', sourceDate: '2000-01-06', evidenceUrl: 'https://example.com/evidence', headline: 'Weekly fixture headline', summary: 'Fixture summary', takeaway: 'Fixture takeaway' }])})
      ON CONFLICT DO NOTHING`;
  }
} finally {
  await sql.end({ timeout: 5 });
}
