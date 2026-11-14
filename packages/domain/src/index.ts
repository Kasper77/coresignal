export const categories = [
  'distributed-systems',
  'cybersecurity',
  'software-architecture',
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

export interface RawArticle {
  id: string;
  sourceId: string;
  canonicalUrl: string;
  title: string;
  author?: string;
  publishedAt?: Date;
  discoveredAt: Date;
  contentFingerprint: string;
}

export interface EditorialArticle {
  id: string;
  headline: string;
  category: Category;
  bigIdea: string;
  whyItMatters: string;
  keyInsights: { insight: string; explanation: string }[];
  practicalTakeaways: { action: string; rationale: string }[];
  originalSource: {
    title: string;
    author?: string;
    url: string;
  };
  wordCount: number;
  readingTimeMinutes: number;
}
