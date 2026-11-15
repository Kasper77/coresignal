import { createDatabase, createEditorialRepository } from '@coresignal/database';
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

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const canonicalUrl = process.env.EDITORIAL_SOURCE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  if (!canonicalUrl) throw new Error('EDITORIAL_SOURCE_URL is required.');

  const parsedUrl = new URL(canonicalUrl);
  if (
    parsedUrl.protocol !== 'https:' ||
    parsedUrl.hostname !== 'netflixtechblog.com'
  ) {
    throw new Error(
      'EDITORIAL_SOURCE_URL must be an HTTPS Netflix TechBlog URL.',
    );
  }

  const { client, db } = createDatabase(databaseUrl);
  try {
    const repository = createEditorialRepository(db);
    const article = await repository.getValidatedArticleByCanonicalUrl(
      canonicalUrl,
    );
    if (!article) {
      throw new Error(
        'No independently validated article exists for the requested source URL.',
      );
    }

    const insights = article.keyInsights as Insight[];
    const takeaways = article.practicalTakeaways as Takeaway[];
    const source = article.originalSource as {
      title: string;
      publisher: string;
      author?: string;
      url: string;
    };
    const lines = [
      '# ' + article.headline,
      '',
      `**Category:** ${article.category}  `,
      `**Reading time:** ${article.readingTimeMinutes} min  `,
      `**Word count:** ${article.wordCount}`,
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
      ...insights.flatMap((item, index) => [
        `### ${index + 1}. ${item.insight}`,
        '',
        item.explanation,
        '',
        `> Evidence from source: “${item.evidenceQuote}”`,
        '',
      ]),
      '## Practical takeaways',
      '',
      ...takeaways.flatMap((item, index) => [
        `### ${index + 1}. ${item.action}`,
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
      '_Editorial preview only. This article has not been published._',
      '',
    ];
    const outputPath =
      process.env.EDITORIAL_PREVIEW_OUTPUT ?? 'editorial-preview.md';
    await writeFile(outputPath, lines.join('\n'), 'utf8');
    console.info(`Exported validated editorial preview to ${outputPath}`);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
