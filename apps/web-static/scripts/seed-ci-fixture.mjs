import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

if (process.env.CI !== 'true') {
  throw new Error('The static-export fixture may only run in CI.');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to seed the static-export CI fixture.');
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
    throw new Error('The category enum has no values; cannot seed the CI fixture.');
  }

  const sourceId = randomUUID();
  const rawArticleId = randomUUID();
  const editorialArticleId = randomUUID();
  const editionDate = new Date('2000-01-01T00:00:00.000Z');
  const sourceUrl = `https://example.com/coresignal-static-export-fixture/${sourceId}`;
  const articleUrl = `https://example.com/coresignal-static-export-fixture/article/${rawArticleId}`;

  await sql.begin(async (transaction) => {
    await transaction`
      INSERT INTO sources (id, name, url, categories)
      VALUES (
        ${sourceId},
        'CoreSignal CI fixture',
        ${sourceUrl},
        ARRAY[${category}]::category[]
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
        'Static export build fixture',
        ${category}::category,
        'A temporary published article proves that static routes are generated.',
        'The CI build needs one published row to exercise article and edition export.',
        ${JSON.stringify([
          {
            insight: 'Static routes must be generated from published content.',
            explanation: 'This fixture exists only in the ephemeral CI database.',
          },
        ])}::jsonb,
        ${JSON.stringify([
          {
            action: 'Verify the generated article and edition pages.',
            rationale: 'The fixture validates the static export pipeline.',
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
      VALUES (${editorialArticleId}, ${editionDate}, 1)
    `;
  });

  console.info('Seeded one temporary published article for the static-export CI build.');
} finally {
  await sql.end({ timeout: 5 });
}
