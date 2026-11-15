import { describe, expect, it, vi } from 'vitest';
import type { EditorialRepository } from '../packages/database/src/editorial-repository';
import type { GeneratedEditorialContent } from '../packages/domain/src/index';
import type { Logger } from 'pino';
import { runEditorialCycle } from '../apps/worker/src/editorial';

const generated: GeneratedEditorialContent = {
  headline: 'Engineering lessons from a production incident',
  category: 'distributed-systems',
  bigIdea:
    'Reliable recovery depends on measurement, rehearsal, and ownership.',
  whyItMatters:
    'Teams need to understand how their systems behave under failure and establish repeatable ways to improve recovery.',
  keyInsights: [
    {
      insight: 'Recovery should be measured.',
      explanation: 'The source recommends measuring recovery during exercises.',
      evidenceQuote: 'measure recovery during controlled',
    },
    {
      insight: 'Lag can affect availability.',
      explanation: 'Sustained replication lag can affect recovery behaviour.',
      evidenceQuote: 'replication lag affects availability',
    },
    {
      insight: 'Ownership needs to be clear.',
      explanation:
        'Documented responsibilities reduce uncertainty during incidents.',
      evidenceQuote: 'documenting clear service ownership',
    },
  ],
  practicalTakeaways: [
    {
      action: 'Monitor lag continuously.',
      rationale: 'Use a lag signal before customer impact occurs.',
      evidenceQuote: 'monitor replication lag continuously',
    },
    {
      action: 'Exercise failover regularly.',
      rationale: 'Controlled failover tests expose recovery weaknesses.',
      evidenceQuote: 'test failover during maintenance',
    },
    {
      action: 'Keep recovery steps documented.',
      rationale: 'Shared instructions help on-call engineers act.',
      evidenceQuote: 'document incident recovery steps',
    },
  ],
  originalSource: {
    title: 'Regional replication postmortem',
    publisher: 'Example Engineering',
    url: 'https://example.com/postmortem',
  },
  wordCount: 180,
  readingTimeMinutes: 1,
  model: 'gpt-6-astra',
  promptVersion: 'coresignal-editorial-v1',
};

const candidate = {
  id: 'raw-1',
  title: 'Regional replication postmortem',
  summary: Array.from({ length: 110 }, (_, index) =>
    index === 0
      ? 'A practical engineering postmortem explains replication lag and failover.'
      : 'The source describes measured recovery, operational ownership, and tested procedures.',
  ).join(' '),
  canonicalUrl: 'https://example.com/postmortem',
  author: 'Jane Engineer',
  sourceName: 'Example Engineering',
  category: 'distributed-systems' as const,
  score: 91,
};

function mockLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as Logger;
}

describe('editorial generation cycle', () => {
  it('generates and persists drafts for eligible ranked candidates', async () => {
    const repository = {
      listCandidatesWithoutDraft: vi.fn().mockResolvedValue([candidate]),
      saveDraft: vi.fn().mockResolvedValue({
        id: 'draft-1',
        rawArticleId: candidate.id,
        status: 'draft',
      }),
    } as unknown as EditorialRepository;
    const generate = vi.fn().mockResolvedValue(generated);
    const result = await runEditorialCycle(repository, mockLogger(), {
      generate,
      canonicalUrl: candidate.canonicalUrl,
    });

    expect(repository.listCandidatesWithoutDraft).toHaveBeenCalledWith(
      'coresignal-editorial-v1',
      expect.any(String),
      45,
      5,
      candidate.canonicalUrl,
    );
    expect(generate).toHaveBeenCalledOnce();
    expect(repository.saveDraft).toHaveBeenCalledWith({
      rawArticleId: candidate.id,
      ...generated,
    });
    expect(result).toEqual({
      candidatesFound: 1,
      draftsCreated: 1,
      alreadyCreated: 0,
      skippedInsufficientSource: 0,
      failed: 0,
    });
  });

  it('skips thin source summaries without invoking the model', async () => {
    const repository = {
      listCandidatesWithoutDraft: vi
        .fn()
        .mockResolvedValue([
          { ...candidate, summary: 'Too little source material.' },
        ]),
      saveDraft: vi.fn(),
    } as unknown as EditorialRepository;
    const generate = vi.fn().mockResolvedValue(generated);

    const result = await runEditorialCycle(repository, mockLogger(), {
      generate,
    });

    expect(generate).not.toHaveBeenCalled();
    expect(repository.saveDraft).not.toHaveBeenCalled();
    expect(result.skippedInsufficientSource).toBe(1);
  });

  it('treats an idempotent save conflict as already created', async () => {
    const repository = {
      listCandidatesWithoutDraft: vi.fn().mockResolvedValue([candidate]),
      saveDraft: vi.fn().mockResolvedValue(null),
    } as unknown as EditorialRepository;

    const result = await runEditorialCycle(repository, mockLogger(), {
      generate: vi.fn().mockResolvedValue(generated),
    });

    expect(result.draftsCreated).toBe(0);
    expect(result.alreadyCreated).toBe(1);
  });
});
