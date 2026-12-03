import { describe, expect, it, vi } from 'vitest';
import type {
  PublicationCandidate,
  PublicationRepository,
} from '@coresignal/database';
import type { Logger } from 'pino';
import {
  parseEditionDate,
  runPublicationCycle,
  selectEditionCandidates,
} from '../apps/worker/src/publication';

function candidate(
  id: string,
  category: PublicationCandidate['category'],
  sourceId: string,
  score: number,
): PublicationCandidate {
  return {
    editorialArticleId: id,
    headline: 'Engineering article ' + id,
    category,
    sourceId,
    score,
    publishedAt: new Date('2026-11-14T10:00:00.000Z'),
  };
}

function mockLogger(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as Logger;
}

describe('daily edition publication', () => {
  it('accepts valid UTC calendar dates and rejects invalid dates', () => {
    expect(parseEditionDate('2026-11-14').toISOString()).toBe(
      '2026-11-14T00:00:00.000Z',
    );
    expect(() => parseEditionDate('2026-02-30')).toThrow(
      'not a valid calendar date',
    );
    expect(() => parseEditionDate('14-11-2026')).toThrow('YYYY-MM-DD');
  });

  it('never selects more than five articles', () => {
    const candidates = Array.from({ length: 8 }, (_, index) =>
      candidate(
        'article-' + index,
        'distributed-systems',
        'source-' + index,
        100 - index,
      ),
    );

    expect(selectEditionCandidates(candidates, 20)).toHaveLength(5);
  });

  it('balances categories and publishers when comparable candidates exist', () => {
    const candidates = [
      candidate('a1', 'distributed-systems', 'aws', 99),
      candidate('a2', 'distributed-systems', 'aws', 98),
      candidate('a3', 'cybersecurity', 'google', 97),
      candidate('a4', 'software-architecture', 'stripe', 96),
      candidate('a5', 'cybersecurity', 'github', 95),
      candidate('a6', 'software-architecture', 'aws', 94),
    ];

    const selected = selectEditionCandidates(candidates, 4);

    expect(selected.map((item) => item.editorialArticleId)).toEqual([
      'a1',
      'a3',
      'a4',
      'a5',
    ]);
    expect(new Set(selected.map((item) => item.sourceId)).size).toBe(4);
  });

  it('gives a validated priority source the last available slot', () => {
    const regular = candidate('regular', 'ai-ml', 'other', 95);
    const priority = {
      ...candidate('priority', 'ai-ml', 'deepmind', 20),
      prioritySource: true,
    };

    const selected = selectEditionCandidates([regular, priority], 1);
    expect(selected).toEqual([priority]);
  });

  it('returns no articles when the configured maximum is zero', () => {
    expect(
      selectEditionCandidates(
        [candidate('a1', 'distributed-systems', 'aws', 99)],
        0,
      ),
    ).toEqual([]);
  });

  it('does not publish an empty edition when no validated article qualifies', async () => {
    const repository = {
      getEdition: vi.fn().mockResolvedValue(null),
      listCandidatesForEdition: vi.fn().mockResolvedValue([]),
      publishEdition: vi.fn(),
    } as unknown as PublicationRepository;
    const result = await runPublicationCycle(repository, mockLogger(), {
      editionDate: '2026-11-14',
    });

    expect(result).toMatchObject({
      editionDate: '2026-11-14',
      candidatesFound: 0,
      selected: 0,
      created: false,
      articleCount: 0,
    });
    expect(repository.publishEdition).not.toHaveBeenCalled();
  });

  it('appends newly validated articles to an existing edition up to the five-story limit', async () => {
    const existing = {
      editionDate: new Date('2026-11-14T00:00:00.000Z'),
      articles: [candidate('a1', 'distributed-systems', 'aws', 99)],
    };
    const repository = {
      getEdition: vi.fn().mockResolvedValue(existing),
      listCandidatesForEdition: vi
        .fn()
        .mockResolvedValue([
          candidate('a2', 'cybersecurity', 'meta', 95),
          candidate('a3', 'software-architecture', 'airbnb', 92),
        ]),
      publishEdition: vi.fn().mockResolvedValue({
        created: true,
        edition: {
          ...existing,
          articles: [
            ...existing.articles,
            candidate('a2', 'cybersecurity', 'meta', 95),
          ],
        },
      }),
    } as unknown as PublicationRepository;

    const result = await runPublicationCycle(repository, mockLogger(), {
      editionDate: '2026-11-14',
    });

    expect(repository.listCandidatesForEdition).toHaveBeenCalledOnce();
    expect(repository.publishEdition).toHaveBeenCalledWith(
      new Date('2026-11-14T00:00:00.000Z'),
      ['a2', 'a3'],
    );
    expect(result).toMatchObject({
      candidatesFound: 2,
      selected: 2,
      created: true,
      articleCount: 2,
    });
  });
});
