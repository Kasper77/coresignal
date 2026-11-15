import { describe, expect, it } from 'vitest';
import {
  isDatabaseReady,
  parseEditionDate,
} from '../apps/web/src/lib/publication';

describe('web database readiness', () => {
  it('reports not ready when no connection string is configured', async () => {
    await expect(isDatabaseReady('')).resolves.toBe(false);
  });
});

describe('published edition date parsing', () => {
  it('parses an ISO calendar date as UTC midnight', () => {
    expect(parseEditionDate('2026-11-15')?.toISOString()).toBe(
      '2026-11-15T00:00:00.000Z',
    );
  });

  it.each(['2026-02-30', '15-11-2026', 'not-a-date', ''])(
    'rejects an invalid edition date: %s',
    (value) => {
      expect(parseEditionDate(value)).toBeNull();
    },
  );
});
