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
          `FAIL ${source.name}: feed parsed but contained no usable articles`,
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
          articleCount: articles.length,
          latestPublishedAt: latest?.publishedAt?.toISOString(),
          categoryPriors: source.categories,
        }),
      );
    } catch {
      failures += 1;
      console.error(`FAIL ${source.name}: feed validation failed`);
    }
  }

  console.info(
    `Source feed validation: ${approvedEditorialSources.length - failures}/${approvedEditorialSources.length} passed.`,
  );
  if (failures > 0) process.exitCode = 1;
}

main().catch(() => {
  console.error('Source validation failed.');
  process.exitCode = 1;
});
