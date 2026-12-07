import { describe, expect, it, vi } from 'vitest';
import type { Logger } from 'pino';
import type { IngestionRepository } from '../packages/database/src/ingestion-repository';
import type { ParsedFeedArticle } from '../packages/ingestion/src/index';
import { runIngestionCycle } from '../apps/worker/src/ingestion';

const article: ParsedFeedArticle = {
  title: 'Reliable systems',
  canonicalUrl: 'https://example.com/reliable-systems',
  contentFingerprint: 'a'.repeat(64),
  publishedAt: new Date('2026-11-01T10:00:00.000Z'),
};

function createLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
  } as unknown as Logger;
}

describe('RSS ingestion cycle', () => {
  it('persists articles and reports duplicate counts', async () => {
    const repository = {
      listEnabledSources: vi.fn().mockResolvedValue([
        {
          id: 'source-1',
          name: 'Example',
          feedUrl: 'https://example.com/feed.xml',
        },
      ]),
      saveArticles: vi.fn().mockResolvedValue({ inserted: 1, duplicates: 2 }),
    } as unknown as IngestionRepository;
    const fetchFeed = vi.fn().mockResolvedValue([article, article, article]);
    const logger = createLogger();

    const summary = await runIngestionCycle(repository, logger, fetchFeed);

    expect(fetchFeed).toHaveBeenCalledOnce();
    expect(repository.saveArticles).toHaveBeenCalledWith('source-1', [
      article,
      article,
      article,
    ]);
    expect(summary).toEqual({
      sources: 1,
      failedSources: 0,
      discovered: 3,
      inserted: 1,
      duplicates: 2,
    });
    expect(logger.info).toHaveBeenCalled();
  });

  it('continues with the next source when one feed fails', async () => {
    const repository = {
      listEnabledSources: vi.fn().mockResolvedValue([
        {
          id: 'source-1',
          name: 'Broken',
          feedUrl: 'https://broken.example/feed.xml',
        },
        {
          id: 'source-2',
          name: 'Healthy',
          feedUrl: 'https://healthy.example/feed.xml',
        },
      ]),
      saveArticles: vi.fn().mockResolvedValue({ inserted: 1, duplicates: 0 }),
    } as unknown as IngestionRepository;
    const fetchFeed = vi
      .fn()
      .mockRejectedValueOnce(new Error('Private feed token (fixture)'))
      .mockResolvedValueOnce([article]);
    const logger = createLogger();

    const summary = await runIngestionCycle(repository, logger, fetchFeed);

    expect(summary).toEqual({
      sources: 2,
      failedSources: 1,
      discovered: 1,
      inserted: 1,
      duplicates: 0,
    });
    expect(repository.saveArticles).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      { sourceId: 'source-1', sourceName: 'Broken' },
      'RSS source fetch failed',
    );
  });

  it('fails the cycle when the source registry cannot be read', async () => {
    const repository = {
      listEnabledSources: vi
        .fn()
        .mockRejectedValue(new Error('Database unavailable')),
      saveArticles: vi.fn(),
    } as unknown as IngestionRepository;

    await expect(runIngestionCycle(repository, createLogger())).rejects.toThrow(
      'Database unavailable',
    );
  });

  it('fails the cycle when persistence fails', async () => {
    const repository = {
      listEnabledSources: vi.fn().mockResolvedValue([
        {
          id: 'source-1',
          name: 'Example',
          feedUrl: 'https://example.com/feed.xml',
        },
      ]),
      saveArticles: vi.fn().mockRejectedValue(new Error('Insert failed')),
    } as unknown as IngestionRepository;
    const fetchFeed = vi.fn().mockResolvedValue([article]);

    await expect(
      runIngestionCycle(repository, createLogger(), fetchFeed),
    ).rejects.toThrow('Insert failed');
  });
});
