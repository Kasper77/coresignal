import {
  createArticleBriefingRepository,
  createDatabase,
} from '@coresignal/database';
import { generateStoryboard } from '../briefings/storyboard.js';
import { ShotstackClient } from '../briefings/shotstack.js';
function required(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required.`);
  return v;
}
async function main() {
  if (process.env.BRIEFINGS_ENABLED !== 'true')
    throw new Error(
      'Set BRIEFINGS_ENABLED=true to explicitly enable M8 generation.',
    );
  const { client, db } = createDatabase(required('DATABASE_URL'));
  const repo = createArticleBriefingRepository(db);
  const provider = new ShotstackClient(
    required('SHOTSTACK_API_KEY'),
    process.env.SHOTSTACK_ENVIRONMENT === 'production' ? 'production' : 'stage',
  );
  try {
    const articles = await repo.listPublishedArticlesMissingBriefings(1);
    const summary = { found: articles.length, submitted: 0, failed: 0 };
    for (const article of articles) {
      let id: string | undefined;
      try {
        const storyboard = await generateStoryboard(
          {
            headline: article.headline,
            category: article.category,
            bigIdea: article.bigIdea,
            whyItMatters: article.whyItMatters,
            keyInsights: article.keyInsights as Array<{
              insight: string;
              explanation: string;
            }>,
          },
          required('OPENAI_API_KEY'),
        );
        const record = await repo.createPendingBriefing(
          article.editorialArticleId,
          storyboard,
        );
        if (!record) continue;
        id = record.id;
        const renderId = await provider.submit(storyboard);
        await repo.markRendering(record.id, 'shotstack', renderId);
        summary.submitted++;
      } catch (error) {
        summary.failed++;
        if (id)
          await repo.markFailed(
            id,
            error instanceof Error ? error.name : 'UNKNOWN_ERROR',
          );
        console.error(
          JSON.stringify({
            articleId: article.editorialArticleId,
            error: error instanceof Error ? error.message : 'Unknown error',
          }),
        );
      }
    }
    console.info(JSON.stringify(summary, null, 2));
  } finally {
    await client.end({ timeout: 5 });
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
