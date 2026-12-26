import { readFile, appendFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  createAiUsageRepository,
  createDatabase,
  weeklyEditions,
  rawArticles,
  editorialArticles,
  publications,
} from '@coresignal/database';
import {
  categories,
  weeklyEditorialTags,
  type WeeklyItem,
} from '@coresignal/domain';
import {
  generateEditorialDraft,
  validateEditorialDraft,
} from '@coresignal/editorial';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  assertAiModelsPriced,
  createMeteredResponsesRequest,
  loadAiBudgetConfig,
} from '../ai-usage.js';

const url = z.url({ protocol: /^https$/ });
const candidateSchema = z.object({
  title: z.string().min(1).max(250),
  url,
  date: z.iso.date(),
  category: z.enum(categories),
  evidenceUrl: url,
  evidenceTitle: z.string(),
  evidenceAuthors: z.array(z.string().max(250)).max(10).optional(),
  evidence: z.string().min(100).max(20000),
});
async function main() {
  const inputs = z
    .object({
      editorial_tag: z.enum(weeklyEditorialTags),
      edition_date: z.iso.date(),
      publish: z.enum(['true', 'false']),
    })
    .parse(
      JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH!, 'utf8')).inputs,
    );
  const candidates = z
    .array(candidateSchema)
    .max(5)
    .parse(JSON.parse(await readFile(process.argv[2]!, 'utf8')));
  const date = new Date(inputs.edition_date + 'T00:00:00Z');
  if (date.getUTCDay() !== 5 || date > new Date())
    throw new Error('Edition date must be a past or current Friday.');
  const oldest = new Date(
    date.getTime() -
      (inputs.editorial_tag === 'mit-tech-review' ? 14 : 7) * 86400000,
  );
  const dbUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  const validator = process.env.OPENAI_VALIDATION_MODEL;
  if (!dbUrl || !apiKey || !model || !validator || model === validator)
    throw new Error('Separate generation and validation models required.');
  const { db, client } = createDatabase(dbUrl);
  const identity = and(
    eq(weeklyEditions.editorialTag, inputs.editorial_tag),
    eq(weeklyEditions.editionDate, inputs.edition_date),
  );
  const output = async () => {
    if (process.env.GITHUB_OUTPUT)
      await appendFile(process.env.GITHUB_OUTPUT, 'published=true\n');
  };
  try {
    const [existing] = await db
      .select({ id: weeklyEditions.id })
      .from(weeklyEditions)
      .where(identity);
    if (existing) {
      if (inputs.publish === 'true') await output();
      return;
    }
    const config = loadAiBudgetConfig();
    // The existing shared meter counts daily and weekly calls. Weekly
    // calls stop at EUR 28 in order to leave at least EUR 7 for daily.
    config.monthlyBudgetMicrosEur = Math.min(
      config.monthlyBudgetMicrosEur,
      28000000,
    );
    assertAiModelsPriced(config, [model, validator]);
    const repository = createAiUsageRepository(client);
    const previous = await db
      .select({ items: weeklyEditions.items })
      .from(weeklyEditions)
      .where(eq(weeklyEditions.editorialTag, inputs.editorial_tag));
    const seen = new Set(
      previous.flatMap((x) =>
        (x.items as WeeklyItem[]).map((i) => i.sourceUrl),
      ),
    );
    const evidenceSeen = new Set<string>();
    const items: WeeklyItem[] = [];
    for (const candidate of candidates) {
      const source = new URL(candidate.url);
      const evidence = new URL(candidate.evidenceUrl);
      const sourceDate = new Date(candidate.date + 'T00:00:00Z');
      if (
        sourceDate < oldest ||
        sourceDate > date ||
        source.search ||
        evidence.search ||
        source.username ||
        source.password ||
        evidence.username ||
        evidence.password ||
        evidence.hostname.endsWith('technologyreview.com') ||
        (inputs.editorial_tag === 'mit-tech-review' &&
          !['www.technologyreview.com', 'technologyreview.com'].includes(
            source.hostname,
          )) ||
        seen.has(candidate.url) ||
        evidenceSeen.has(candidate.evidenceUrl)
      )
        continue;
      seen.add(candidate.url);
      evidenceSeen.add(candidate.evidenceUrl);
      try {
        const [published] = await db
          .select({ id: editorialArticles.id })
          .from(publications)
          .innerJoin(
            editorialArticles,
            eq(publications.editorialArticleId, editorialArticles.id),
          )
          .innerJoin(
            rawArticles,
            eq(editorialArticles.rawArticleId, rawArticles.id),
          )
          .where(eq(rawArticles.canonicalUrl, candidate.evidenceUrl))
          .limit(1);
        const draft = await generateEditorialDraft(
          {
            rawArticleId: createHash('sha256')
              .update(candidate.evidenceUrl)
              .digest('hex'),
            title: candidate.evidenceTitle,
            sourceName: evidence.hostname,
            canonicalUrl: candidate.evidenceUrl,
            summary: candidate.evidence,
            score: 0,
            category: candidate.category,
          },
          {
            model,
            request: createMeteredResponsesRequest({
              apiKey,
              operation: 'weekly-generation',
              config,
              repository,
            }),
          },
        );
        const review = await validateEditorialDraft(
          {
            sourceTitle: candidate.evidenceTitle,
            publisher: evidence.hostname,
            sourceUrl: candidate.evidenceUrl,
            summary: candidate.evidence,
            draft,
          },
          {
            model: validator,
            request: createMeteredResponsesRequest({
              apiKey,
              operation: 'weekly-validation',
              config,
              repository,
            }),
          },
        );
        if (!review.passed) continue;
        const item: WeeklyItem = {
          title: candidate.title,
          category: candidate.category,
          sourceUrl: candidate.url,
          sourceDate: candidate.date,
          evidenceUrl: candidate.evidenceUrl,
          evidenceTitle: candidate.evidenceTitle,
          evidenceAuthors: candidate.evidenceAuthors ?? [],
          headline: draft.headline,
          summary: draft.bigIdea,
          takeaway: draft.whyItMatters,
          nextStep: draft.practicalTakeaways[0]?.action ?? '',
          ...(published ? { existingArticleId: published.id } : {}),
        };
        // Discard evidence quotes and private context. Never use private chats as evidence.
        items.push(item);
      } catch {
        console.warn(
          'One candidate failed editorial validation or budget; skipped.',
        );
      }
    }
    if (!items.length) throw new Error('No independently validated items.');
    if (inputs.publish !== 'true') {
      console.info('Validation passed; no publication.');
      return;
    }
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${inputs.editorial_tag + ':' + inputs.edition_date})::bigint)`,
      );
      await tx
        .insert(weeklyEditions)
        .values({
          editorialTag: inputs.editorial_tag,
          editionDate: inputs.edition_date,
          items,
        })
        .onConflictDoNothing();
    });
    await output();
  } finally {
    await client.end();
  }
}
main().catch(() => {
  console.error('Weekly publication failed; no unvalidated publication.');
  process.exitCode = 1;
});
