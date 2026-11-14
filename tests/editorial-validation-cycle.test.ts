import { describe, expect, it, vi } from 'vitest';
import type {
  EditorialRepository,
} from '../packages/database/src/editorial-repository';
import type { GeneratedEditorialContent } from '../packages/domain/src/index';
import type {
  EditorialValidationResult,
} from '../packages/editorial/src/validation';
import type { Logger } from 'pino';
import {
  runEditorialValidationCycle,
} from '../apps/worker/src/editorial-validation';

const draft: GeneratedEditorialContent = {
  headline: 'Engineering lessons from a regional recovery exercise',
  category: 'distributed-systems',
  bigIdea:
    'Reliable recovery depends on measurement, rehearsal, and explicit ownership.',
  whyItMatters:
    'The source describes how an outage exposed recovery weaknesses and how the team used monitoring and exercises to address them. These practices help engineers understand whether their response procedures work before customer impact occurs.',
  keyInsights: [
    {
      insight: 'Recovery should be measured.',
      explanation:
        'The source describes measuring recovery time during controlled exercises.',
      evidenceQuote: 'measured recovery time during',
    },
    {
      insight: 'Lag can affect availability.',
      explanation:
        'The report links delayed replication with longer recovery for customer-facing services.',
      evidenceQuote: 'replication lag threatens availability',
    },
    {
      insight: 'Ownership needs to be clear.',
      explanation:
        'The review recommends documenting service ownership and recovery steps.',
      evidenceQuote: 'Clear service ownership lets',
    },
  ],
  practicalTakeaways: [
    {
      action: 'Monitor replication lag.',
      rationale:
        'The source recommends alerting on sustained lag before customer requests are affected.',
      evidenceQuote: 'sustained replication lag before',
    },
    {
      action: 'Exercise failover regularly.',
      rationale:
        'Controlled failover exercises help the team measure recovery time and identify gaps.',
      evidenceQuote: 'test failover during maintenance',
    },
    {
      action: 'Document recovery ownership.',
      rationale:
        'The report recommends defining service ownership and recording recovery steps for on-call engineers.',
      evidenceQuote: 'defining service ownership and',
    },
  ],
  originalSource: {
    title: 'Regional recovery review',
    publisher: 'Example Engineering',
    url: 'https://example.com/recovery',
  },
  wordCount: 160,
  readingTimeMinutes: 1,
  model: 'test-model',
  promptVersion: 'coresignal-editorial-v1',
};

const candidate = {
  editorialArticleId: 'editorial-1',
  rawArticleId: 'raw-1',
  title: 'Regional recovery review',
  summary: Array.from(
    { length: 110 },
    () =>
      'The source describes measured recovery and tested operational procedures.',
  ).join(' '),
  canonicalUrl: 'https://example.com/recovery',
  author: null,
  sourceName: 'Example Engineering',
  score: 91,
  headline: draft.headline,
  category: draft.category,
  bigIdea: draft.bigIdea,
  whyItMatters: draft.whyItMatters,
  keyInsights: draft.keyInsights,
  practicalTakeaways: draft.practicalTakeaways,
  originalSource: draft.originalSource,
  wordCount: draft.wordCount,
  readingTimeMinutes: draft.readingTimeMinutes,
  model: draft.model,
  promptVersion: draft.promptVersion,
  validationAttempts: 0,
};

const pass: EditorialValidationResult = {
  passed: true,
  summary: 'All material claims and takeaways are supported by the source.',
  reasons: [],
};

const fail: EditorialValidationResult = {
  passed: false,
  summary: 'The draft includes an unsupported claim.',
  reasons: [
    {
      code: 'UNSUPPORTED_CLAIM',
      section: 'bigIdea',
      itemIndex: 0,
      message: 'The source does not support the stated causal relationship.',
    },
  ],
};

function mockLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as Logger;
}

function mockRepository(rows = [candidate]) {
  return {
    listDraftsPendingValidation: vi.fn().mockResolvedValue(rows),
    saveRetryDraft: vi.fn().mockResolvedValue(true),
    completeValidation: vi.fn().mockResolvedValue(true),
  } as unknown as EditorialRepository;
}

describe('editorial validation cycle', () => {
  it('marks a passing draft validated without regenerating it', async () => {
    const repository = mockRepository();
    const validate = vi.fn().mockResolvedValue(pass);
    const generate = vi.fn();

    const result = await runEditorialValidationCycle(
      repository,
      mockLogger(),
      { validate, generate },
    );

    expect(validate).toHaveBeenCalledOnce();
    expect(generate).not.toHaveBeenCalled();
    expect(repository.completeValidation).toHaveBeenCalledWith(
      expect.objectContaining({
        passed: true,
        editorialArticleId: 'editorial-1',
      }),
    );
    expect(result).toMatchObject({
      validated: 1,
      rejected: 0,
      regenerated: 0,
      failed: 0,
    });
  });

  it('regenerates once and validates the revised draft', async () => {
    const repository = mockRepository();
    const validate = vi
      .fn()
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(pass);
    const generate = vi.fn().mockResolvedValue({
      ...draft,
      headline: 'Revised engineering lessons from a regional recovery exercise',
    });

    const result = await runEditorialValidationCycle(
      repository,
      mockLogger(),
      { validate, generate },
    );

    expect(generate).toHaveBeenCalledOnce();
    expect(generate.mock.calls[0]?.[0].correctionFeedback).toEqual(
      expect.arrayContaining([expect.stringContaining('UNSUPPORTED_CLAIM')]),
    );
    expect(repository.saveRetryDraft).toHaveBeenCalledOnce();
    expect(validate).toHaveBeenCalledTimes(2);
    expect(repository.completeValidation).toHaveBeenCalledWith(
      expect.objectContaining({ passed: true }),
    );
    expect(result).toMatchObject({
      validated: 1,
      regenerated: 1,
      rejected: 0,
      failed: 0,
    });
  });

  it(
    'rejects the draft when the single regeneration still fails validation',
    async () => {
      const repository = mockRepository();
      const validate = vi.fn().mockResolvedValue(fail);
      const generate = vi.fn().mockResolvedValue(draft);

      const result = await runEditorialValidationCycle(
        repository,
        mockLogger(),
        { validate, generate },
      );

      expect(generate).toHaveBeenCalledOnce();
      expect(validate).toHaveBeenCalledTimes(2);
      expect(repository.completeValidation).toHaveBeenCalledWith(
        expect.objectContaining({ passed: false }),
      );
      expect(result).toMatchObject({
        rejected: 1,
        regenerated: 1,
        validated: 0,
      });
    },
  );

  it('never regenerates a draft that has already used its retry', async () => {
    const repository = mockRepository([
      { ...candidate, validationAttempts: 1 },
    ]);
    const validate = vi.fn().mockResolvedValue(fail);
    const generate = vi.fn();

    const result = await runEditorialValidationCycle(
      repository,
      mockLogger(),
      { validate, generate },
    );

    expect(generate).not.toHaveBeenCalled();
    expect(repository.saveRetryDraft).not.toHaveBeenCalled();
    expect(repository.completeValidation).toHaveBeenCalledWith(
      expect.objectContaining({ passed: false }),
    );
    expect(result.rejected).toBe(1);
  });

  it(
    'leaves a draft pending when the validator service is unavailable',
    async () => {
      const repository = mockRepository();
      const validate = vi
        .fn()
        .mockRejectedValue(new Error('validator unavailable'));

      const result = await runEditorialValidationCycle(
        repository,
        mockLogger(),
        { validate },
      );

      expect(repository.saveRetryDraft).not.toHaveBeenCalled();
      expect(repository.completeValidation).not.toHaveBeenCalled();
      expect(result.failed).toBe(1);
    },
  );

  it(
    'does not reject a draft when a regeneration infrastructure call fails',
    async () => {
      const repository = mockRepository();
      const validate = vi.fn().mockResolvedValue(fail);
      const generate = vi
        .fn()
        .mockRejectedValue(new Error('OpenAI unavailable'));

      const result = await runEditorialValidationCycle(
        repository,
        mockLogger(),
        { validate, generate },
      );

      expect(repository.saveRetryDraft).not.toHaveBeenCalled();
      expect(repository.completeValidation).not.toHaveBeenCalled();
      expect(result.failed).toBe(1);
    },
  );
});
