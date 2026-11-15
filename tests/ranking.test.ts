import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEIGHTS,
  SCORING_VERSION,
  classifyCategory,
  rankArticle,
  scoreArticle,
  selectCandidates,
  type ArticleScore,
  type RankedCandidate,
} from '../packages/ranking/src/index';

function candidate(
  id: string,
  score: number,
  overrides: Partial<RankedCandidate> = {},
): RankedCandidate {
  const articleScore: ArticleScore = {
    category: 'distributed-systems',
    relevance: score,
    practicalApplicability: score,
    novelty: score,
    technicalDepth: score,
    industryImpact: score,
    total: score,
    scoringVersion: SCORING_VERSION,
    rationale: {
      relevance: [],
      practicalApplicability: [],
      novelty: [],
      technicalDepth: [],
      industryImpact: [],
    },
  };

  return {
    id,
    sourceId: 'source-1',
    sourceName: 'Example source',
    categories: ['distributed-systems'],
    title: `Article ${id}`,
    canonicalUrl: `https://example.com/${id}`,
    contentFingerprint: id,
    score: articleScore,
    ...overrides,
  };
}

describe('article scoring', () => {
  it('is deterministic and returns an explainable weighted score', () => {
    const input = {
      title: 'Postmortem: improving distributed database availability',
      summary:
        'A practical guide to replication, consensus, failover and latency. We reduced production lag by 80ms using Kafka.',
    };

    const first = scoreArticle(input, 'distributed-systems');
    const second = scoreArticle(input, 'distributed-systems');

    expect(first).toEqual(second);
    expect(first.scoringVersion).toBe('heuristic-v1');
    expect(first.total).toBeGreaterThan(0);
    expect(first.total).toBeLessThanOrEqual(100);
    expect(first.rationale.relevance.length).toBeGreaterThan(0);
    expect(first.rationale.technicalDepth.length).toBeGreaterThan(0);
    expect(DEFAULT_WEIGHTS).toEqual({
      relevance: 30,
      practicalApplicability: 25,
      novelty: 20,
      technicalDepth: 15,
      industryImpact: 10,
    });
  });

  it('scores category relevance differently for different editorial categories', () => {
    const article = {
      title: 'A practical guide to rotating service credentials',
      summary:
        'Implement authentication changes and patch a critical vulnerability in production.',
    };

    const security = scoreArticle(article, 'cybersecurity');
    const architecture = scoreArticle(article, 'software-architecture');

    expect(security.relevance).toBeGreaterThan(architecture.relevance);
  });

  it('classifies from article content and uses the source category only as a fallback', () => {
    expect(
      classifyCategory(
        {
          title: 'Mitigating authentication vulnerabilities',
          summary:
            'A guide to encryption, exploits, credential rotation, and zero trust.',
        },
        ['distributed-systems'],
      ),
    ).toBe('cybersecurity');

    expect(
      classifyCategory(
        { title: 'An engineering story', summary: 'A general team update.' },
        ['distributed-systems'],
      ),
    ).toBe('distributed-systems');
  });

  it('ranks a complete article with its inferred category and scoring version', () => {
    const result = rankArticle({
      id: 'article-1',
      sourceId: 'source-1',
      sourceName: 'Security engineering',
      categories: ['distributed-systems'],
      title: 'Postmortem: fixing a production authentication vulnerability',
      canonicalUrl: 'https://example.com/security-postmortem',
      contentFingerprint: 'fingerprint-1',
      summary:
        'A practical guide to credential rotation, encryption, and incident response.',
    });

    expect(result.score.category).toBe('cybersecurity');
    expect(result.score.scoringVersion).toBe(SCORING_VERSION);
    expect(result.score.rationale.relevance.length).toBeGreaterThan(0);
  });

  it('classifies the expanded engineering taxonomy from technical signals', () => {
    expect(
      classifyCategory(
        {
          title: 'Optimising large language model inference',
          summary: 'GPU kernels and transformer serving.',
        },
        ['software-architecture'],
      ),
    ).toBe('ai-ml');

    expect(
      classifyCategory(
        {
          title: 'Building reliable data pipelines',
          summary: 'Streaming ingestion with Kafka and Flink.',
        },
        ['software-architecture'],
      ),
    ).toBe('data-engineering');

    expect(
      classifyCategory(
        {
          title: 'Kubernetes cluster autoscaling',
          summary: 'Cloud-native infrastructure with Terraform.',
        },
        ['software-architecture'],
      ),
    ).toBe('cloud-infrastructure');

    expect(
      classifyCategory(
        {
          title: 'Improving developer experience with a new CLI',
          summary: 'A code review and debugging tool.',
        },
        ['software-architecture'],
      ),
    ).toBe('developer-tools');
  });

  it('supports custom weights and rejects invalid weight configurations', () => {
    const article = {
      title: 'Distributed database replication guide',
      summary: 'How to configure consensus and improve availability.',
    };
    const weighted = scoreArticle(article, 'distributed-systems', {
      relevance: 100,
      practicalApplicability: 0,
      novelty: 0,
      technicalDepth: 0,
      industryImpact: 0,
    });

    expect(weighted.total).toBe(weighted.relevance);
    expect(() =>
      scoreArticle(article, 'distributed-systems', {
        relevance: 0,
        practicalApplicability: 0,
        novelty: 0,
        technicalDepth: 0,
        industryImpact: 0,
      }),
    ).toThrow(/positive sum/);
  });
});

describe('candidate selection', () => {
  it('sorts deterministically, filters weak stories, and applies source/category caps', () => {
    const candidates = [
      candidate('low', 30, { sourceId: 'source-3' }),
      candidate('high-a', 95, { sourceId: 'source-1' }),
      candidate('high-b', 90, { sourceId: 'source-1' }),
      candidate('high-c', 85, { sourceId: 'source-1' }),
      candidate('high-d', 80, {
        sourceId: 'source-2',
        score: {
          ...candidate('tmp', 80).score,
          category: 'cybersecurity',
        },
      }),
      candidate('high-e', 75, {
        sourceId: 'source-3',
        score: {
          ...candidate('tmp2', 75).score,
          category: 'software-architecture',
        },
      }),
    ];

    const selected = selectCandidates(candidates, {
      limit: 5,
      minimumScore: 45,
      maxPerSource: 2,
      maxPerCategory: 3,
    });

    expect(selected.map((item) => item.id)).toEqual([
      'high-a',
      'high-b',
      'high-d',
      'high-e',
    ]);
    expect(selected.some((item) => item.id === 'low')).toBe(false);
  });

  it('suppresses duplicate fingerprints even when they come from different sources', () => {
    const selected = selectCandidates([
      candidate('first', 90, { contentFingerprint: 'same-story' }),
      candidate('duplicate', 85, {
        sourceId: 'source-2',
        contentFingerprint: 'same-story',
      }),
    ]);

    expect(selected.map((item) => item.id)).toEqual(['first']);
  });

  it('uses canonical URL as the final stable tie-breaker', () => {
    const selected = selectCandidates([
      candidate('b', 70, { canonicalUrl: 'https://example.com/b' }),
      candidate('a', 70, { canonicalUrl: 'https://example.com/a' }),
    ]);

    expect(selected.map((item) => item.id)).toEqual(['a', 'b']);
  });
});
