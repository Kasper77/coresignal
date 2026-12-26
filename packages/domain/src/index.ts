export const MIN_SOURCE_WORDS = 100;

export const categories = [
  'distributed-systems',
  'cybersecurity',
  'software-architecture',
  'ai-ml',
  'data-engineering',
  'cloud-infrastructure',
  'developer-tools',
] as const;

export type Category = (typeof categories)[number];

export interface Source {
  id: string;
  name: string;
  url: string;
  feedUrl?: string;
  categories: Category[];
  enabled: boolean;
  pollingIntervalMinutes: number;
}

export interface DiscoveredArticle {
  title: string;
  canonicalUrl: string;
  contentFingerprint: string;
  summary?: string;
  author?: string;
  publishedAt?: Date;
}

export interface RawArticle extends DiscoveredArticle {
  id: string;
  sourceId: string;
  discoveredAt: Date;
}

export interface EditorialKeyInsight {
  insight: string;
  explanation: string;
  evidenceQuote: string;
}

export interface EditorialPracticalTakeaway {
  action: string;
  rationale: string;
  evidenceQuote: string;
}

export interface EditorialSource {
  title: string;
  publisher: string;
  author?: string;
  url: string;
}

export interface GeneratedEditorialContent {
  headline: string;
  category: Category;
  bigIdea: string;
  whyItMatters: string;
  keyInsights: EditorialKeyInsight[];
  practicalTakeaways: EditorialPracticalTakeaway[];
  originalSource: EditorialSource;
  wordCount: number;
  readingTimeMinutes: number;
  model: string;
  promptVersion: string;
}

export type EditorialStatus = 'draft' | 'validated' | 'rejected' | 'published';

export interface EditorialArticle extends GeneratedEditorialContent {
  id: string;
  rawArticleId: string;
  status: EditorialStatus;
  createdAt: Date;
}

export * from './article-briefing';

export const weeklyEditorialTags = ['mit-tech-review', 'ai-frontier'] as const;
export type WeeklyEditorialTag = (typeof weeklyEditorialTags)[number];
export type EditorialTag = 'daily-engineering' | WeeklyEditorialTag;
export const editorialTagLabels: Record<EditorialTag, string> = {
  'daily-engineering': 'Daily Engineering',
  'mit-tech-review': 'MIT Tech Review',
  'ai-frontier': 'AI Frontier',
};
export interface WeeklyItem {
  title: string;
  category: Category;
  sourceUrl: string;
  sourceDate: string;
  evidenceUrl: string;
  evidenceTitle?: string;
  evidenceAuthors?: string[];
  headline: string;
  summary: string;
  takeaway: string;
  nextStep?: string;
  existingArticleId?: string;
}
export interface WeeklyEdition {
  editorialTag: WeeklyEditorialTag;
  editionDate: string;
  publishedAt: Date;
  items: WeeklyItem[];
}
