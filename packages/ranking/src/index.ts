import type { Category, DiscoveredArticle } from '@coresignal/domain';

export const SCORING_VERSION = 'heuristic-v1';

export interface ScoringWeights {
  relevance: number;
  practicalApplicability: number;
  novelty: number;
  technicalDepth: number;
  industryImpact: number;
}

export interface ScoreRationale {
  relevance: string[];
  practicalApplicability: string[];
  novelty: string[];
  technicalDepth: string[];
  industryImpact: string[];
}

export interface ArticleScore {
  category: Category;
  relevance: number;
  practicalApplicability: number;
  novelty: number;
  technicalDepth: number;
  industryImpact: number;
  total: number;
  scoringVersion: string;
  rationale: ScoreRationale;
}

export interface RankingInput extends DiscoveredArticle {
  id: string;
  sourceId: string;
  sourceName: string;
  categories: Category[];
}

export interface RankedCandidate extends RankingInput {
  id: string;
  score: ArticleScore;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  relevance: 30,
  practicalApplicability: 25,
  novelty: 20,
  technicalDepth: 15,
  industryImpact: 10,
};

export const CATEGORY_SIGNALS: Record<Category, string[]> = {
  'distributed-systems': [
    'distributed',
    'consensus',
    'replication',
    'partition',
    'availability',
    'consistency',
    'latency',
    'database',
    'messaging',
    'queue',
    'streaming',
    'kafka',
    'cassandra',
    'sharding',
    'failover',
    'microservice',
    'microservices',
    'scaling',
    'resilience',
    'reliability',
  ],
  cybersecurity: [
    'security',
    'vulnerability',
    'exploit',
    'attack',
    'threat',
    'malware',
    'ransomware',
    'encryption',
    'authentication',
    'authorization',
    'identity',
    'credential',
    'zero-day',
    'zero day',
    'breach',
    'patch',
    'cve-',
    'supply chain',
    'tls',
    'cryptography',
  ],
  'ai-ml': [
    'artificial intelligence',
    'machine learning',
    'deep learning',
    'neural network',
    'neural networks',
    'large language model',
    'large language models',
    'llm',
    'llms',
    'transformer',
    'transformers',
    'inference',
    'training',
    'fine-tuning',
    'fine tuning',
    'embedding',
    'embeddings',
    'vector model',
    'retrieval-augmented',
    'rag',
    'gpu',
    'accelerator',
  ],
  'data-engineering': [
    'data engineering',
    'data pipeline',
    'data pipelines',
    'etl',
    'elt',
    'data warehouse',
    'data lake',
    'lakehouse',
    'data ingestion',
    'data processing',
    'stream processing',
    'batch processing',
    'analytics engineering',
    'dbt',
    'spark',
    'flink',
    'warehouse',
    'query engine',
    'data platform',
  ],
  'cloud-infrastructure': [
    'cloud infrastructure',
    'cloud platform',
    'kubernetes',
    'k8s',
    'container',
    'containers',
    'service mesh',
    'load balancer',
    'infrastructure as code',
    'terraform',
    'serverless',
    'cloud native',
    'cloud-native',
    'compute',
    'storage',
    'networking',
    'observability',
    'deployment',
    'autoscaling',
    'auto-scaling',
    'cluster',
  ],
  'developer-tools': [
    'developer tool',
    'developer tools',
    'developer experience',
    'devex',
    'ide',
    'code editor',
    'compiler',
    'build system',
    'build tool',
    'debugger',
    'debugging',
    'testing framework',
    'test framework',
    'ci/cd',
    'continuous integration',
    'continuous delivery',
    'version control',
    'git',
    'code review',
    'sdk',
    'cli',
    'command line',
    'api client',
  ],
  'software-architecture': [
    'architecture',
    'architectural',
    'design',
    'system design',
    'api',
    'interface',
    'modular',
    'monolith',
    'microservice',
    'microservices',
    'event-driven',
    'event driven',
    'domain-driven',
    'domain driven',
    'refactor',
    'design pattern',
    'codebase',
    'abstraction',
    'service boundary',
  ],
};

const UNIVERSAL_ENGINEERING_SIGNALS = [
  'software',
  'engineering',
  'production',
  'system',
  'developer',
  'platform',
  'infrastructure',
  'performance',
  'testing',
  'deployment',
  'observability',
  'monitoring',
];

const PRACTICAL_SIGNALS = [
  'how to',
  'step-by-step',
  'step by step',
  'guide',
  'implement',
  'implementation',
  'migrate',
  'migration',
  'deploy',
  'configure',
  'configuration',
  'benchmark',
  'example',
  'checklist',
  'runbook',
  'troubleshoot',
  'debug',
  'measure',
  'compare',
  'build',
  'design',
  'recommend',
  'lessons learned',
];

const NOVELTY_SIGNALS = [
  'lessons learned',
  'case study',
  'postmortem',
  'incident report',
  'experiment',
  'we built',
  'what we learned',
  'trade-off',
  'tradeoff',
  'unexpected',
  'under the hood',
  'internals',
  'new approach',
  'rethinking',
  'at scale',
];

const TECHNICAL_SIGNALS = [
  'algorithm',
  'architecture',
  'consensus',
  'protocol',
  'transaction',
  'concurrency',
  'parallelism',
  'throughput',
  'latency',
  'cache',
  'index',
  'partition',
  'encryption',
  'token',
  'scheduler',
  'kernel',
  'runtime',
  'compiler',
  'database',
  'replication',
  'consistency',
  'serialization',
  'benchmark',
  'kubernetes',
  'container',
  'tls',
  'http',
  'grpc',
  'sql',
];

const IMPACT_SIGNALS = [
  'production',
  'outage',
  'incident',
  'breach',
  'critical',
  'enterprise',
  'millions',
  'billion',
  'global',
  'regulation',
  'compliance',
  'supply chain',
  'customer impact',
  'downtime',
  'availability',
  'reliability',
  'cost',
  'scale',
  'scaling',
  'resilience',
];

function normalise(text: string): string {
  return text.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();
}

function findSignals(text: string, signals: string[]): string[] {
  return signals.filter((signal) => text.includes(signal));
}

function scoreFromSignals(
  base: number,
  matched: string[],
  pointsPerMatch: number,
  cap = 100,
): number {
  return Math.min(cap, base + matched.length * pointsPerMatch);
}

function calculateWeightedTotal(
  dimensions: Omit<
    ArticleScore,
    'category' | 'total' | 'scoringVersion' | 'rationale'
  >,
  weights: ScoringWeights,
): number {
  const totalWeight = Object.values(weights).reduce(
    (sum, value) => sum + value,
    0,
  );
  if (
    totalWeight <= 0 ||
    Object.values(weights).some((value) => !Number.isFinite(value) || value < 0)
  ) {
    throw new Error(
      'Scoring weights must be non-negative and have a positive sum.',
    );
  }

  const weighted =
    dimensions.relevance * weights.relevance +
    dimensions.practicalApplicability * weights.practicalApplicability +
    dimensions.novelty * weights.novelty +
    dimensions.technicalDepth * weights.technicalDepth +
    dimensions.industryImpact * weights.industryImpact;

  return Math.round(weighted / totalWeight);
}

export function scoreArticle(
  article: Pick<DiscoveredArticle, 'title' | 'summary'>,
  category: Category,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
): ArticleScore {
  const text = normalise([article.title, article.summary ?? ''].join(' '));
  const categorySignals = findSignals(text, CATEGORY_SIGNALS[category]);
  const universalSignals = findSignals(text, UNIVERSAL_ENGINEERING_SIGNALS);
  const practicalSignals = findSignals(text, PRACTICAL_SIGNALS);
  const noveltySignals = findSignals(text, NOVELTY_SIGNALS);
  const technicalSignals = findSignals(text, TECHNICAL_SIGNALS);
  const impactSignals = findSignals(text, IMPACT_SIGNALS);
  const hasQuantitativeEvidence =
    /\b\d+(?:\.\d+)?\s?(?:%|ms|s|seconds?|minutes?|hours?|x|gb|tb|rps|qps)\b/i.test(
      text,
    );
  const hasCodeOrConfig =
    /\b(?:json|yaml|sql|typescript|python|go|rust|java)\b/i.test(text) ||
    text.includes(String.fromCharCode(96).repeat(3));

  const dimensions = {
    relevance: scoreFromSignals(15, categorySignals, 12),
    practicalApplicability: scoreFromSignals(15, practicalSignals, 11),
    novelty: Math.min(
      100,
      20 + noveltySignals.length * 15 + (hasQuantitativeEvidence ? 10 : 0),
    ),
    technicalDepth: Math.min(
      100,
      15 +
        technicalSignals.length * 7 +
        (hasQuantitativeEvidence ? 10 : 0) +
        (hasCodeOrConfig ? 10 : 0),
    ),
    industryImpact: scoreFromSignals(15, impactSignals, 10),
  };

  const rationale: ScoreRationale = {
    relevance: [
      ...categorySignals.map((signal) => `Category signal: ${signal}`),
      ...universalSignals.map((signal) => `Engineering signal: ${signal}`),
    ],
    practicalApplicability: practicalSignals.map(
      (signal) => `Practical signal: ${signal}`,
    ),
    novelty: [
      ...noveltySignals.map((signal) => `Novelty signal: ${signal}`),
      ...(hasQuantitativeEvidence ? ['Contains quantitative evidence'] : []),
    ],
    technicalDepth: [
      ...technicalSignals.map((signal) => `Technical signal: ${signal}`),
      ...(hasQuantitativeEvidence ? ['Contains quantitative evidence'] : []),
      ...(hasCodeOrConfig
        ? ['Contains code or technology-specific detail']
        : []),
    ],
    industryImpact: impactSignals.map((signal) => `Impact signal: ${signal}`),
  };

  return {
    category,
    ...dimensions,
    total: calculateWeightedTotal(dimensions, weights),
    scoringVersion: SCORING_VERSION,
    rationale,
  };
}

export function classifyCategory(
  article: Pick<DiscoveredArticle, 'title' | 'summary'>,
  sourceCategories: Category[],
): Category {
  const text = normalise([article.title, article.summary ?? ''].join(' '));
  const candidates = (Object.keys(CATEGORY_SIGNALS) as Category[]).map(
    (category) => ({
      category,
      matches: findSignals(text, CATEGORY_SIGNALS[category]).length,
      sourcePrior: sourceCategories.includes(category) ? 0.25 : 0,
    }),
  );
  candidates.sort(
    (left, right) =>
      right.matches + right.sourcePrior - (left.matches + left.sourcePrior) ||
      left.category.localeCompare(right.category),
  );
  const winner = candidates[0];
  if (winner && winner.matches > 0) return winner.category;
  return sourceCategories[0] ?? 'software-architecture';
}

export function rankArticle(
  article: RankingInput,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
): RankedCandidate {
  const category = classifyCategory(article, article.categories);
  return {
    ...article,
    id: article.id,
    score: scoreArticle(article, category, weights),
  };
}

export interface CandidateSelectionOptions {
  limit?: number;
  minimumScore?: number;
  maxPerSource?: number;
  maxPerCategory?: number;
}

export function selectCandidates(
  candidates: RankedCandidate[],
  options: CandidateSelectionOptions = {},
): RankedCandidate[] {
  const {
    limit = 5,
    minimumScore = 45,
    maxPerSource = 2,
    maxPerCategory = 3,
  } = options;

  if (limit < 0 || maxPerSource < 1 || maxPerCategory < 1) {
    throw new Error('Candidate selection limits are invalid.');
  }

  const sorted = [...candidates].sort((left, right) => {
    if (right.score.total !== left.score.total) {
      return right.score.total - left.score.total;
    }

    const dateDifference =
      (right.publishedAt?.getTime() ?? 0) - (left.publishedAt?.getTime() ?? 0);
    if (dateDifference !== 0) return dateDifference;

    return left.canonicalUrl.localeCompare(right.canonicalUrl);
  });

  const selected: RankedCandidate[] = [];
  const fingerprints = new Set<string>();
  const sourceCounts = new Map<string, number>();
  const categoryCounts = new Map<Category, number>();

  for (const candidate of sorted) {
    if (selected.length >= limit) break;
    if (candidate.score.total < minimumScore) continue;
    if (fingerprints.has(candidate.contentFingerprint)) continue;

    const sourceCount = sourceCounts.get(candidate.sourceId) ?? 0;
    if (sourceCount >= maxPerSource) continue;

    const categoryCount = categoryCounts.get(candidate.score.category) ?? 0;
    if (categoryCount >= maxPerCategory) continue;

    selected.push(candidate);
    fingerprints.add(candidate.contentFingerprint);
    sourceCounts.set(candidate.sourceId, sourceCount + 1);
    categoryCounts.set(candidate.score.category, categoryCount + 1);
  }

  return selected;
}
