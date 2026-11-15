import type { EditorialRepository } from '@coresignal/database';
import {
  DEFAULT_EDITORIAL_MODEL,
  EDITORIAL_VALIDATION_PROMPT_VERSION,
  EditorialGenerationError,
  generateEditorialDraft,
  validateEditorialDraft,
  type EditorialGenerationInput,
  type EditorialValidationInput,
  type EditorialValidationIssue,
  type EditorialValidationResult,
} from '@coresignal/editorial';
import type { GeneratedEditorialContent } from '@coresignal/domain';
import type { Logger } from 'pino';
import { isAiBudgetExceededError } from './ai-usage.js';

export interface EditorialValidationCycleSummary {
  draftsFound: number;
  validated: number;
  rejected: number;
  regenerated: number;
  failed: number;
}

type Candidate = Awaited<
  ReturnType<EditorialRepository['listDraftsPendingValidation']>
>[number];

type ValidateDraft = (
  input: EditorialValidationInput,
) => ReturnType<typeof validateEditorialDraft>;

type GenerateDraft = (
  input: EditorialGenerationInput,
) => Promise<GeneratedEditorialContent>;

function toDraft(candidate: Candidate): GeneratedEditorialContent {
  return {
    headline: candidate.headline,
    category: candidate.category,
    bigIdea: candidate.bigIdea,
    whyItMatters: candidate.whyItMatters,
    keyInsights:
      candidate.keyInsights as GeneratedEditorialContent['keyInsights'],
    practicalTakeaways:
      candidate.practicalTakeaways as GeneratedEditorialContent['practicalTakeaways'],
    originalSource:
      candidate.originalSource as GeneratedEditorialContent['originalSource'],
    wordCount: candidate.wordCount,
    readingTimeMinutes: candidate.readingTimeMinutes,
    model: candidate.model,
    promptVersion: candidate.promptVersion,
  };
}

function validationInput(
  candidate: Candidate,
  draft: GeneratedEditorialContent,
): EditorialValidationInput {
  return {
    sourceTitle: candidate.title,
    publisher: candidate.sourceName,
    ...(candidate.author ? { sourceAuthor: candidate.author } : {}),
    sourceUrl: candidate.canonicalUrl,
    summary: candidate.summary ?? '',
    draft,
  };
}

function generationInput(
  candidate: Candidate,
  correctionFeedback: string[],
): EditorialGenerationInput {
  return {
    rawArticleId: candidate.rawArticleId,
    title: candidate.title,
    sourceName: candidate.sourceName,
    canonicalUrl: candidate.canonicalUrl,
    category: candidate.category,
    score: candidate.score,
    summary: candidate.summary ?? '',
    ...(candidate.author ? { author: candidate.author } : {}),
    correctionFeedback,
  };
}

function regenerationFailure(
  error: EditorialGenerationError,
): EditorialValidationIssue {
  return {
    code: 'REGENERATION_FAILED',
    section: 'article',
    itemIndex: 0,
    message: `The single permitted regeneration attempt failed: ${error.message}`,
  };
}

export async function runEditorialValidationCycle(
  repository: EditorialRepository,
  logger: Logger,
  options: {
    apiKey?: string;
    model?: string;
    validatorModel?: string;
    limit?: number;
    canonicalUrl?: string;
    validate?: ValidateDraft;
    generate?: GenerateDraft;
  } = {},
): Promise<EditorialValidationCycleSummary> {
  const model = options.model ?? DEFAULT_EDITORIAL_MODEL;
  const validatorModel = options.validatorModel ?? model;
  const limit = options.limit ?? 5;
  const validate =
    options.validate ??
    ((input) =>
      validateEditorialDraft(input, {
        ...(options.apiKey ? { apiKey: options.apiKey } : {}),
        model: validatorModel,
      }));
  const generate =
    options.generate ??
    ((input) =>
      generateEditorialDraft(input, {
        ...(options.apiKey ? { apiKey: options.apiKey } : {}),
        model,
      }));

  const candidates = await repository.listDraftsPendingValidation(
    limit,
    options.canonicalUrl,
  );
  const summary: EditorialValidationCycleSummary = {
    draftsFound: candidates.length,
    validated: 0,
    rejected: 0,
    regenerated: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    const draft = toDraft(candidate);
    let firstResult: EditorialValidationResult;

    try {
      firstResult = await validate(validationInput(candidate, draft));
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      summary.failed += 1;
      logger.error(
        { err: error, editorialArticleId: candidate.editorialArticleId },
        'Independent editorial validation failed; draft remains unpublished',
      );
      continue;
    }

    if (firstResult.passed) {
      try {
        const recorded = await repository.completeValidation({
          editorialArticleId: candidate.editorialArticleId,
          rawArticleId: candidate.rawArticleId,
          passed: true,
          reasons: {
            attempt: candidate.validationAttempts + 1,
            summary: firstResult.summary,
            issues: firstResult.reasons,
          },
          validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
        });
        if (recorded) summary.validated += 1;
      } catch (error) {
        if (isAiBudgetExceededError(error)) throw error;
        summary.failed += 1;
        logger.error(
          { err: error, editorialArticleId: candidate.editorialArticleId },
          'Could not persist the editorial validation result',
        );
      }
      continue;
    }

    if (candidate.validationAttempts >= 1) {
      try {
        const recorded = await repository.completeValidation({
          editorialArticleId: candidate.editorialArticleId,
          rawArticleId: candidate.rawArticleId,
          passed: false,
          reasons: {
            attempt: candidate.validationAttempts + 1,
            summary: firstResult.summary,
            issues: firstResult.reasons,
          },
          validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
        });
        if (recorded) {
          summary.rejected += 1;
          logger.warn(
            {
              editorialArticleId: candidate.editorialArticleId,
              reasons: firstResult.reasons,
            },
            'Editorial draft rejected after its single permitted regeneration',
          );
        }
      } catch (error) {
        if (isAiBudgetExceededError(error)) throw error;
        summary.failed += 1;
        logger.error(
          { err: error, editorialArticleId: candidate.editorialArticleId },
          'Could not persist the editorial rejection',
        );
      }
      continue;
    }

    let revisedDraft: GeneratedEditorialContent;
    try {
      revisedDraft = await generate(
        generationInput(
          candidate,
          firstResult.reasons.map(
            (reason) => `${reason.code} (${reason.section}): ${reason.message}`,
          ),
        ),
      );
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      if (error instanceof EditorialGenerationError) {
        const reasons = [...firstResult.reasons, regenerationFailure(error)];
        try {
          const recorded = await repository.completeValidation({
            editorialArticleId: candidate.editorialArticleId,
            rawArticleId: candidate.rawArticleId,
            passed: false,
            reasons: {
              attempt: 1,
              summary:
                'The draft failed validation and regeneration did not produce a usable draft.',
              issues: reasons,
            },
            validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
          });
          if (recorded) summary.rejected += 1;
        } catch (persistError) {
          summary.failed += 1;
          logger.error(
            {
              err: persistError,
              editorialArticleId: candidate.editorialArticleId,
            },
            'Could not persist rejection after regeneration failed',
          );
        }
      } else {
        summary.failed += 1;
        logger.error(
          { err: error, editorialArticleId: candidate.editorialArticleId },
          'Regeneration failed; draft remains pending validation',
        );
      }
      continue;
    }

    try {
      const saved = await repository.saveRetryDraft({
        editorialArticleId: candidate.editorialArticleId,
        rawArticleId: candidate.rawArticleId,
        draft: revisedDraft,
        reasons: {
          attempt: 1,
          summary: firstResult.summary,
          issues: firstResult.reasons,
        },
        validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
      });
      if (!saved) continue;
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      summary.failed += 1;
      logger.error(
        { err: error, editorialArticleId: candidate.editorialArticleId },
        'Could not persist the bounded editorial regeneration',
      );
      continue;
    }

    summary.regenerated += 1;

    let secondResult: EditorialValidationResult;
    try {
      secondResult = await validate(validationInput(candidate, revisedDraft));
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      summary.failed += 1;
      logger.error(
        { err: error, editorialArticleId: candidate.editorialArticleId },
        'Validation of the regenerated draft failed; it remains pending and will not be regenerated again',
      );
      continue;
    }

    try {
      const recorded = await repository.completeValidation({
        editorialArticleId: candidate.editorialArticleId,
        rawArticleId: candidate.rawArticleId,
        passed: secondResult.passed,
        reasons: {
          attempt: 2,
          summary: secondResult.summary,
          issues: secondResult.reasons,
        },
        validationPromptVersion: EDITORIAL_VALIDATION_PROMPT_VERSION,
      });
      if (recorded) {
        if (secondResult.passed) {
          summary.validated += 1;
        } else {
          summary.rejected += 1;
        }
      }
    } catch (error) {
      if (isAiBudgetExceededError(error)) throw error;
      summary.failed += 1;
      logger.error(
        { err: error, editorialArticleId: candidate.editorialArticleId },
        'Could not persist the final validation result',
      );
    }
  }

  logger.info(summary, 'Editorial validation cycle completed');
  return summary;
}
