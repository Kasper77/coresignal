import { eq, desc } from 'drizzle-orm';
import {
  createDatabase,
  editorialArticles,
  rawArticles,
  sources,
} from '@coresignal/database';
import { writeFile } from 'node:fs/promises';

interface Insight {
  insight: string;
  explanation: string;
  evidenceQuote: string;
}

interface Takeaway {
  action: string;
  rationale: string;
  evidenceQuote: string;
}

interface Source {
  title: string;
  publisher: string;
  author?: string;
  url: string;
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    const articles = await db
      .select({
        headline: editorialArticles.headline,
        category: editorialArticles.category,
        bigIdea: editorialArticles.bigIdea,
        whyItMatters: editorialArticles.whyItMatters,
        keyInsights: editorialArticles.keyInsights,
        practicalTakeaways: editorialArticles.practicalTakeaways,
        originalSource: editorialArticles.originalSource,
        wordCount: editorialArticles.wordCount,
        readingTimeMinutes: editorialArticles.readingTimeMinutes,
        sourceTitle: rawArticles.title,
        sourceUrl: rawArticles.canonicalUrl,
        sourceName: sources.name,
        createdAt: editorialArticles.createdAt,
      })
      .from(editorialArticles)
      .innerJoin(
        rawArticles,
        eq(editorialArticles.rawArticleId, rawArticles.id),
      )
      .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
      .where(eq(editorialArticles.status, 'validated'))
      .orderBy(desc(editorialArticles.createdAt))
      .limit(25);

    if (articles.length === 0 && !process.argv.includes('--allow-empty')) {
      throw new Error(
        'No independently validated articles are available for editorial review.',
      );
    }

    const sections = articles.map((article, index) => {
      const insights = article.keyInsights as Insight[];
      const takeaways = article.practicalTakeaways as Takeaway[];
      const source = article.originalSource as Source;
      return [
        `# ${index + 1}. ${article.headline}`,
        '',
        `**Category:** ${article.category}  `,
        `**Reading time:** ${article.readingTimeMinutes} min  `,
        `**Word count:** ${article.wordCount}  `,
        `**Publisher:** ${source.publisher}`,
        '',
        '## The big idea',
        '',
        article.bigIdea,
        '',
        '## Why it matters',
        '',
        article.whyItMatters,
        '',
        '## Key insights',
        '',
        ...insights.flatMap((item, itemIndex) => [
          `### ${itemIndex + 1}. ${item.insight}`,
          '',
          item.explanation,
          '',
          `> Evidence from source: “${item.evidenceQuote}”`,
          '',
        ]),
        '## Practical takeaways',
        '',
        ...takeaways.flatMap((item, itemIndex) => [
          `### ${itemIndex + 1}. ${item.action}`,
          '',
          item.rationale,
          '',
          `> Evidence from source: “${item.evidenceQuote}”`,
          '',
        ]),
        '## Original source',
        '',
        `- **Article:** [${source.title}](${source.url})`,
        `- **Publisher:** ${source.publisher}`,
        ...(source.author ? [`- **Author:** ${source.author}`] : []),
        `- **Feed item:** [${article.sourceTitle}](${article.sourceUrl})`,
        '',
        '---',
        '',
      ].join('\n');
    });

    const outputPath =
      process.env.EDITORIAL_PREVIEW_OUTPUT ?? 'editorial-preview.md';
    await writeFile(
      outputPath,
      [
        '# CoreSignal — editorial review',
        '',
        `Validated articles ready for publication: ${articles.length}`,
        '',
        articles.length === 0
          ? 'No independently validated articles are available for editorial review.'
          : 'Every article below passed the independent editorial validation gate. Review the complete editorial output and its source links.',
        '',
        ...sections,
      ].join('\n'),
      'utf8',
    );
    console.info(
      JSON.stringify(
        { exportedArticles: articles.length, outputPath },
        null,
        2,
      ),
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
