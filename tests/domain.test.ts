import { describe, expect, it } from 'vitest';
import { categories } from '../packages/domain/src/index';

describe('CoreSignal domain', () => {
  it('defines the supported editorial categories', () => {
    expect(categories).toEqual([
      'distributed-systems',
      'cybersecurity',
      'software-architecture',
      'ai-ml',
      'data-engineering',
      'cloud-infrastructure',
      'developer-tools',
    ]);
  });

  it('does not duplicate category identifiers', () => {
    expect(new Set(categories).size).toBe(categories.length);
  });
});
