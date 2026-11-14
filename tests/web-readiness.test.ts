import { describe, expect, it } from 'vitest';
import { isDatabaseReady } from '../apps/web/src/lib/publication';

describe('web database readiness', () => {
  it('reports not ready when no connection string is configured', async () => {
    await expect(isDatabaseReady('')).resolves.toBe(false);
  });
});
