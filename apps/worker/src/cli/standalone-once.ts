import { createHash } from 'node:crypto';
import { readFile, appendFile } from 'node:fs/promises';
import {
  createAiUsageRepository,
  createDatabase,
  editorialArticles,
  editorialEvaluations,
  publications,
  rawArticles,
  sources,
} from '@coresignal/database';
import { categories } from '@coresignal/domain';
import {
  EDITORIAL_VALIDATION_PROMPT_VERSION,
  generateEditorialDraft,
  validateEditorialDraft,
} from '@coresignal/editorial';
import { and, eq, lt, min, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  assertAiModelsPriced,
  createMeteredResponsesRequest,
  loadAiBudgetConfig,
} from '../ai-usage.js';

const sourceSchema = z.object({
  title: z.string().min(1).max(250),
  url: z.url({ protocol: /^https$/ }),
  summary: z.string().min(100).max(28000),
});
const inputsSchema = z.object({
  inputs: z.object({
    category: z.enum(categories),
    publish: z.enum(['true', 'false']),
  }),
});
const fingerprint = (value: string) =>
  createHash('sha256').update(value).digest('hex');

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  const validatorModel = process.env.OPENAI_VALIDATION_MODEL;
  const sourceFile = process.argv[2];
  const eventFile = process.env.GITHUB_EVENT_PATH;
  if (
    !sourceFile ||
    !eventFile ||
    !databaseUrl ||
    !apiKey ||
    !model ||
    !validatorModel
  ) {
    throw new Error('Missing standalone editorial configuration.');
  }
  const { inputs } = inputsSchema.parse(
    JSON.parse(await readFile(eventFile, 'utf8')),
  );
  const source = sourceSchema.parse(
    JSON.parse(await readFile(sourceFile, 'utf8')),
  );
  const url = new URL(source.url);
  source.url = url.href;
  const publisher = url.hostname.replace(/^www\./, '');
  const config = loadAiBudgetConfig();
  assertAiModelsPriced(config, [model, validatorModel]);
  const { db, client } = createDatabase(databaseUrl);

  async function publishedId() {
    const [row] = await db
      .select({
        id: publications.editorialArticleId,
        position: publications.position,
      })
      .from(publications)
      .innerJoin(
        editorialArticles,
        eq(editorialArticles.id, publications.editorialArticleId),
      )
      .innerJoin(
        rawArticles,
        eq(rawArticles.id, editorialArticles.rawArticleId),
      )
      .where(eq(rawArticles.canonicalUrl, source.url))
      .limit(1);
    return row;
  }

  async function report(message: string) {
    console.info(message);
    if (process.env.GITHUB_STEP_SUMMARY)
      await appendFile(process.env.GITHUB_STEP_SUMMARY, message + '\n');
  }

  async function output(id: string) {
    if (process.env.GITHUB_OUTPUT)
      await appendFile(process.env.GITHUB_OUTPUT, `article_id=${id}\n`);
  }

  try {
    const previous = await publishedId();
    if (previous) {
      await report(
        'This source is already published. No new article was created.',
      );
      if (inputs.publish === 'true' && previous.position < 0)
        await output(previous.id);
      return;
    }
    const repository = createAiUsageRepository(client);
    const draft = await generateEditorialDraft(
      {
        rawArticleId: fingerprint(source.url),
        title: source.title,
        sourceName: publisher,
        canonicalUrl: source.url,
        category: inputs.category,
        score: 0,
        summary: source.summary,
      },
      {
        model,
        request: createMeteredResponsesRequest({
          apiKey,
          operation: 'generation',
          config,
          repository,
        }),
      },
    );
    const review = await validateEditorialDraft(
      {
        sourceTitle: source.title,
        publisher,
        sourceUrl: source.url,
        summary: source.summary,
        draft,
      },
      {
        model: validatorModel,
        request: createMeteredResponsesRequest({
          apiKey,
          operation: 'validation',
          config,
          repository,
        }),
      },
    );
    if (!review.passed)
      throw new Error(
        'The article did not pass independent editorial validation.',
      );
    if (inputs.publish !== 'true') {
      await report(
        'Editorial validation passed. Preview only: no article was saved or deployed.',
      );
      return;
    }

    const now = new Date();
    const editionDate = new Date(
      now.toISOString().slice(0, 10) + 'T00:00:00.000Z',
    );
    const id = await db.transaction(async (tx) => {
      // Same transaction lock as the daily publication writer.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${editionDate.toISOString()})::bigint)`,
      );
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${'standalone:' + source.url})::bigint)`,
      );
      const [known] = await tx
        .select({ id: rawArticles.id })
        .from(rawArticles)
        .where(eq(rawArticles.canonicalUrl, source.url))
        .limit(1);
      if (known) {
        // Do not overwrite feed-owned evidence, drafts or publication state.
        return null;
      }
      const sourceKey = 'https://coresignal.dev/standalone/';
      await tx
        .insert(sources)
        .values({
          name: 'CoreSignal standalone submissions',
          url: sourceKey,
          categories: [...categories],
          enabled: false,
        })
        .onConflictDoNothing({ target: sources.url });
      const [channel] = await tx
        .select({ id: sources.id })
        .from(sources)
        .where(and(eq(sources.url, sourceKey), eq(sources.enabled, false)));
      if (!channel)
        throw new Error('Standalone source registry is not isolated.');
      const [raw] = await tx
        .insert(rawArticles)
        .values({
          sourceId: channel.id,
          canonicalUrl: source.url,
          title: source.title,
          contentFingerprint: fingerprint(source.summary),
        })
        .onConflictDoNothing({ target: rawArticles.canonicalUrl })
        .returning({ id: rawArticles.id });
      if (!raw) return null;
      const [article] = await tx
        .insert(editorialArticles)
        .values({
          ...draft,
          rawArticleId: raw.id,
          status: 'published',
        })
        .returning({ id: editorialArticles.id });
      if (!article) throw new Error('Could not save the standalone article.');
      const [positions] = await tx
        .select({ lowest: min(publications.position) })
        .from(publications)
        .where(
          and(
            eq(publications.editionDate, editionDate),
            lt(publications.position, 0),
          ),
        );
      await tx.insert(publications).values({
        editionDate,
        editorialArticleId: article.id,
        position: (positions?.lowest ?? 0) - 1,
      });
      await tx.insert(editorialEvaluations).values({
        rawArticleId: raw.id,
        passed: true,
        reasons: [],
        promptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
      });
      return article.id;
    });
    if (!id)
      throw new Error(
        'This URL already has a feed or editorial record. No record was overwritten.',
      );
    await output(id);
    await report(
      'Validation passed and the standalone article was saved. Deployment follows.',
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  const safe = [
    'Missing standalone editorial configuration.',
    'The article did not pass independent editorial validation.',
    'This URL already has a feed or editorial record. No record was overwritten.',
  ];
  console.error(
    error instanceof Error && safe.includes(error.message)
      ? error.message
      : 'Standalone editorial processing failed. Check the source, model configuration, and budget.',
  );
  process.exitCode = 1;
});
