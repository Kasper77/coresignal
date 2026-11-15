import type { EditorialRepository } from '@coresignal/database';
import {
  DEFAULT_EDITORIAL_MODEL,
  EDITORIAL_PROMPT_VERSION,
  EditorialGenerationError,
  generateEditorialDraft,
  MIN_SOURCE_WORDS,
  type EditorialGenerationInput,
} from '@coresignal/editorial';
import { SCORING_VERSION } from '@coresignal/ranking';
import type { Logger } from 'pino';
import { isAiBudgetExceededError } from './ai-usage.js';

export interface EditorialCycleSummary {
  candidatesFound: number;
  draftsCreated: number;
  alreadyCreated: number;
  skippedInsufficientSource: number;
  failed: number;
}

type GenerateDraft = (
  input: EditorialGenerationInput,
) => ReturnType<typeof generateEditorialDraft>;

export async function runEditorialCycle(
  repository: EditorialRepository,
  logger: Logger,
  options: {
    apiKey?: string;
    model?: string;
    minimumScore?: number;
    limit?: number;
    canonicalUrl?: string;
    generate?: GenerateDraft;
  } = {},
): Promise<EditorialCycleSummary> {
  const promptVersion = EDITORIAL_PROMPT_VERSION;
  const model = options.model ?? DEFAULT_EDITORIAL_MODEL;
  const minimumScore = options.minimumScore ?? 45;
  const limit = options.limit ?? 5;
  const generate =
    options.generate ??
    ((input) =>
      generateEditorialDraft(input, {
        ...(options.apiKey ? { apiKey: options.apiKey } : {}),
        model,
      }));

  const candidates = await repository.listCandidatesWithoutDraft(
    promptVersion,
    SCORING_VERSION,
    minimumScore,
    limit,
    options.canonicalUrl,
  );

  const summary: EditorialCycleSummary = {
    candidatesFound: candidates.length,
    draftsCreated: 0,
    alreadyCreated: 0,
    skippedInsufficientSource: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    if (
      !candidate.summary ||
      candidate.summary.trim().split(/\s+/).filter(Boolean).length <
        MIN_SOURCE_WORDS
    ) {
      summary.skippedInsufficientSource += 1;
      logger.warn(
        { articleId: candidate.id, title: candidate.title },
        'Editorial draft skipped because the feed summary is too short',
      );
      continue;
    }

    try {
      const generated = await generate({
        rawArticleId: candidate.id,
        title: candidate.title,
        sourceName: candidate.sourceName,
        canonicalUrl: candidate.canonicalUrl,
        category: candidate.category,
        score: candidate.score,
        summary: candidate.summary,
        ...(candidate.author ? { author: candidate.author } : {}),
      });

      const saved = await repository.saveDraft({
        rawArticleId: candidate.id,
        ...generated,
      });

      if (saved) {
        summary.draftsCreated += 1;
        logger.info(
          {
            articleId: candidate.id,
            editorialArticleId: saved.id,
            model,
            promptVersion,
            wordCount: generated.wordCount,
          },
          'Editorial draft generated and saved',
        );
      } else {
        summary.alreadyCreated += 1;
      }
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      if (
        error instanceof EditorialGenerationError &&
        error.code === 'INSUFFICIENT_SOURCE_MATERIAL'
      ) {
        summary.skippedInsufficientSource += 1;
      } else {
        summary.failed += 1;
        logger.error(
          { err: error, articleId: candidate.id, title: candidate.title },
          'Editorial generation failed',
        );
      }
    }
  }

  logger.info(summary, 'Editorial generation cycle completed');
  return summary;
}
