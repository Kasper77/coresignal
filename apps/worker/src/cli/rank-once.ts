import { createDatabase, createRankingRepository } from '@coresignal/database';
import pino from 'pino';
import { runRankingCycle } from '../ranking.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
    const result = await runRankingCycle(
      createRankingRepository(db),
      logger,
      {
        minimumScore: Number.parseInt(
          process.env.RANKING_MINIMUM_SCORE ?? '45',
          10,
        ),
      },
    );

    console.info(
      JSON.stringify(
        {
          ...result,
          candidates: result.candidates.map((candidate) => ({
            title: candidate.title,
            source: candidate.sourceName,
            category: candidate.score.category,
            score: candidate.score.total,
            scoreBreakdown: {
              relevance: candidate.score.relevance,
              practicalApplicability: candidate.score.practicalApplicability,
              novelty: candidate.score.novelty,
              technicalDepth: candidate.score.technicalDepth,
              industryImpact: candidate.score.industryImpact,
            },
            rationale: candidate.score.rationale,
            url: candidate.canonicalUrl,
          })),
        },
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
