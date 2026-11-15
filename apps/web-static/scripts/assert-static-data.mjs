import postgres from 'postgres';

async function main() {
  if (process.env.CORESIGNAL_REQUIRE_PUBLISHED_EDITION !== 'true') return;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is required when a published edition is required for static export.',
    );
  }

  const client = postgres(databaseUrl, {
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });

  try {
    const [result] = await client`
      SELECT COUNT(*)::integer AS count
      FROM publications AS publication
      INNER JOIN editorial_articles AS article
        ON article.id = publication.editorial_article_id
      WHERE article.status = 'published'
    `;

    if (!result || result.count < 1) {
      throw new Error(
        'No published CoreSignal articles exist. Refusing to deploy an empty static publication.',
      );
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
