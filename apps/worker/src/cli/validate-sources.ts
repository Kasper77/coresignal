import { approvedEditorialSources } from '../source-catalog.js';
import { fetchAndParseFeed } from '@coresignal/ingestion';

async function main(): Promise<void> {
  let failures = 0;

  for (const source of approvedEditorialSources) {
    try {
      const articles = await fetchAndParseFeed(source.feedUrl);
      if (articles.length === 0) {
        failures += 1;
        console.error(
          `FAIL ${source.name}: feed parsed but contained no usable articles (${source.feedUrl})`,
        );
        continue;
      }

      const latest = articles
        .slice()
        .sort(
          (left, right) =>
            (right.publishedAt?.getTime() ?? 0) -
            (left.publishedAt?.getTime() ?? 0),
        )[0];

      console.info(
        JSON.stringify({
          status: 'PASS',
          source: source.name,
          feedUrl: source.feedUrl,
          articleCount: articles.length,
          latestTitle: latest?.title,
          latestPublishedAt: latest?.publishedAt?.toISOString(),
          categoryPriors: source.categories,
        }),
      );
    } catch (error) {
      failures += 1;
      console.error(
        `FAIL ${source.name}: ${error instanceof Error ? error.message : String(error)} (${source.feedUrl})`,
      );
    }
  }

  console.info(
    `Source feed validation: ${approvedEditorialSources.length - failures}/${approvedEditorialSources.length} passed.`,
  );
  if (failures > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
