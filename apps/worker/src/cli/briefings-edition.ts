import { spawnSync } from 'node:child_process';
import { createDatabase } from '@coresignal/database';

async function main() {
  const { DATABASE_URL, EDITION_DATE, BRIEFINGS_ENABLED } = process.env;
  if (BRIEFINGS_ENABLED !== 'true' || !DATABASE_URL || !EDITION_DATE) {
    throw new Error(
      'BRIEFINGS_ENABLED=true, DATABASE_URL, and EDITION_DATE are required.',
    );
  }
  const { client } = createDatabase(DATABASE_URL);
  try {
    const articles = await client<{ editorial_article_id: string }[]>`
      SELECT editorial_article_id FROM publications
      WHERE edition_date = ${EDITION_DATE}::date
      ORDER BY position
      LIMIT 5
    `;
    if (!articles.length)
      throw new Error('The requested edition has no published articles.');
    for (const { editorial_article_id } of articles) {
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'src/cli/briefings-once.ts'],
        {
          env: { ...process.env, BRIEFING_ARTICLE_ID: editorial_article_id },
          stdio: 'inherit',
          timeout:
            process.env.SHOTSTACK_ENVIRONMENT === 'production'
              ? 330_000
              : 450_000,
        },
      );
      const [briefing] = await client<{ status: string }[]>`
        SELECT status FROM article_briefings WHERE editorial_article_id = ${editorial_article_id}
      `;
      if (result.status !== 0 || briefing?.status !== 'ready') {
        console.error(
          `Briefing unavailable for article ${editorial_article_id}.`,
        );
        process.exitCode = 1;
      }
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
