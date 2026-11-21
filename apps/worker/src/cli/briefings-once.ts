import { setTimeout as delay } from 'node:timers/promises';
import {
  createAiUsageRepository,
  createArticleBriefingRepository,
  createDatabase,
} from '@coresignal/database';
import {
  assertAiModelsPriced,
  createMeteredResponsesRequest,
  loadAiBudgetConfig,
} from '../ai-usage.js';
import {
  cleanExpiredBriefings,
  reconcileBriefing,
} from '../briefings/lifecycle.js';
import { createBriefingStorage } from '../briefings/r2.js';
import { ShotstackClient } from '../briefings/shotstack.js';
import { generateStoryboard } from '../briefings/storyboard.js';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

async function main() {
  if (process.env.BRIEFINGS_ENABLED !== 'true') {
    throw new Error(
      'Set BRIEFINGS_ENABLED=true to explicitly enable M8 processing.',
    );
  }

  const args = process.argv.slice(2);
  const cleanupOnly = args.length === 1 && args[0] === '--cleanup-only';
  if (args.length && !cleanupOnly)
    throw new Error('Usage: briefings:once [--cleanup-only]');

  const environment = process.env.SHOTSTACK_ENVIRONMENT || 'stage';
  if (environment !== 'stage' && environment !== 'production') {
    throw new Error('SHOTSTACK_ENVIRONMENT must be stage or production.');
  }
  const providerName =
    environment === 'stage' ? 'shotstack' : 'shotstack-production';
  const databaseUrl = required('DATABASE_URL');
  const storage = createBriefingStorage({
    accountId: required('R2_ACCOUNT_ID'),
    bucket: required('R2_BUCKET'),
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
  });
  const { client, db } = createDatabase(databaseUrl);
  const repository = createArticleBriefingRepository(db);

  try {
    const cleanup = await cleanExpiredBriefings(
      repository,
      storage,
      providerName,
    );
    console.info(JSON.stringify({ cleanup }));
    if (cleanup.errors.length) process.exitCode = 1;
    if (cleanupOnly) return;

    const articleId = process.env.BRIEFING_ARTICLE_ID;
    let briefing = await repository.findRendering(providerName, articleId);
    const provider = new ShotstackClient(
      required('SHOTSTACK_API_KEY'),
      environment,
    );
    if (!briefing) {
      const [article] = await repository.listPublishedArticlesMissingBriefings(
        1,
        articleId,
      );
      if (!article) return;

      const model =
        process.env.BRIEFING_STORYBOARD_MODEL ||
        process.env.OPENAI_MODEL ||
        'gpt-6-astra';
      const config = loadAiBudgetConfig();
      assertAiModelsPriced(config, [model]);
      const request = createMeteredResponsesRequest({
        apiKey: required('OPENAI_API_KEY'),
        operation: 'briefing-storyboard',
        config,
        repository: createAiUsageRepository(client),
      });
      const record = await repository.createPendingBriefing(
        article.editorialArticleId,
      );
      if (!record) return;

      let storyboard;
      try {
        storyboard = await generateStoryboard(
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
          { model, request },
        );
      } catch (error) {
        // There is no render to recover. A later invocation can try the article again.
        await repository.discardPending(record.id);
        throw error;
      }

      let renderId: string;
      try {
        renderId = await provider.submit(storyboard);
      } catch (error) {
        // A network error can follow acceptance by Shotstack. Avoid a second
        // submission until the operator has reconciled the provider account.
        await repository.markFailed(
          record.id,
          'pending',
          'RENDER_SUBMISSION_UNCONFIRMED',
        );
        throw error;
      }
      try {
        if (
          !(await repository.markRendering(
            record.id,
            providerName,
            renderId,
            storyboard,
          ))
        ) {
          throw new Error('Briefing is no longer pending.');
        }
      } catch (error) {
        console.error(
          JSON.stringify({ briefingId: record.id, providerRenderId: renderId }),
        );
        throw error;
      }
      briefing = {
        id: record.id,
        providerRenderId: renderId,
        storyboard,
        createdAt: new Date(),
      };
    }

    // Keep individual invocations bounded. The persisted render ID allows
    // another invocation to resume a slow or temporarily unavailable render.
    for (let attempt = 0; attempt < 12; attempt++) {
      if (attempt > 0) await delay(5_000);
      const status = await reconcileBriefing(briefing, {
        repository,
        provider,
        storage,
      });
      if (status === 'rendering') continue;
      console.info(JSON.stringify({ briefingId: briefing.id, status }));
      if (status === 'failed') process.exitCode = 1;
      return;
    }
    console.info(
      JSON.stringify({ briefingId: briefing.id, status: 'rendering' }),
    );
  } finally {
    storage.close();
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
