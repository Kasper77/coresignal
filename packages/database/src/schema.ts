import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { categories } from '@coresignal/domain';

export const categoryEnum = pgEnum('category', categories);
export const editorialStatusEnum = pgEnum('editorial_status', [
  'draft',
  'validated',
  'rejected',
  'published',
]);

export const sources = pgTable('sources', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  url: text('url').notNull().unique(),
  feedUrl: text('feed_url'),
  categories: categoryEnum('categories').array().notNull(),
  enabled: boolean('enabled').notNull().default(true),
  pollingIntervalMinutes: integer('polling_interval_minutes')
    .notNull()
    .default(60),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rawArticles = pgTable(
  'raw_articles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    canonicalUrl: text('canonical_url').notNull().unique(),
    title: text('title').notNull(),
    feedSummary: text('feed_summary'),
    author: text('author'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    contentFingerprint: varchar('content_fingerprint', {
      length: 128,
    }).notNull(),
  },
  (table) => [index('raw_articles_source_id_idx').on(table.sourceId)],
);

export const editorialArticles = pgTable(
  'editorial_articles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rawArticleId: uuid('raw_article_id')
      .notNull()
      .references(() => rawArticles.id),
    headline: text('headline').notNull(),
    category: categoryEnum('category').notNull(),
    bigIdea: text('big_idea').notNull(),
    whyItMatters: text('why_it_matters').notNull(),
    keyInsights: jsonb('key_insights').notNull(),
    practicalTakeaways: jsonb('practical_takeaways').notNull(),
    originalSource: jsonb('original_source').notNull(),
    wordCount: integer('word_count').notNull(),
    readingTimeMinutes: integer('reading_time_minutes').notNull(),
    promptVersion: varchar('prompt_version', { length: 64 }).notNull(),
    model: varchar('model', { length: 128 }).notNull(),
    status: editorialStatusEnum('status').notNull().default('draft'),
    validationAttempts: integer('validation_attempts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('editorial_articles_article_prompt_unique').on(
      table.rawArticleId,
      table.promptVersion,
    ),
    index('editorial_articles_status_created_idx').on(
      table.status,
      table.createdAt,
    ),
  ],
);

export const articleScores = pgTable(
  'article_scores',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rawArticleId: uuid('raw_article_id')
      .notNull()
      .references(() => rawArticles.id),
    category: categoryEnum('category').notNull(),
    relevance: integer('relevance').notNull(),
    practicalApplicability: integer('practical_applicability').notNull(),
    novelty: integer('novelty').notNull(),
    technicalDepth: integer('technical_depth').notNull(),
    industryImpact: integer('industry_impact').notNull(),
    total: integer('total').notNull(),
    scoringVersion: varchar('scoring_version', { length: 64 })
      .notNull()
      .default('heuristic-v1'),
    rationale: jsonb('rationale'),
    evaluatedAt: timestamp('evaluated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('article_scores_article_version_unique').on(
      table.rawArticleId,
      table.scoringVersion,
    ),
    index('article_scores_total_idx').on(table.total),
  ],
);

export const publications = pgTable(
  'publications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    editorialArticleId: uuid('editorial_article_id')
      .notNull()
      .unique()
      .references(() => editorialArticles.id),
    editionDate: timestamp('edition_date', { withTimezone: true }).notNull(),
    // Positive positions belong to daily editions; negative ones are standalone.
    position: integer('position').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('publications_edition_position_unique').on(
      table.editionDate,
      table.position,
    ),
  ],
);

export const editorialEvaluations = pgTable('editorial_evaluations', {
  id: uuid('id').defaultRandom().primaryKey(),
  rawArticleId: uuid('raw_article_id')
    .notNull()
    .references(() => rawArticles.id),
  passed: boolean('passed').notNull(),
  reasons: jsonb('reasons').notNull(),
  promptVersion: varchar('prompt_version', { length: 64 }).notNull(),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const aiUsageEvents = pgTable(
  'ai_usage_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    usageMonth: varchar('usage_month', { length: 7 }).notNull(),
    model: varchar('model', { length: 128 }).notNull(),
    operation: varchar('operation', { length: 32 }).notNull(),
    reservedInputTokens: integer('reserved_input_tokens').notNull(),
    reservedOutputTokens: integer('reserved_output_tokens').notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    budgetCostMicrosEur: bigint('budget_cost_micros_eur', {
      mode: 'number',
    }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('reserved'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    index('ai_usage_events_month_created_idx').on(
      table.usageMonth,
      table.createdAt,
    ),
  ],
);

export const briefingStatusEnum = pgEnum('briefing_status', [
  'pending',
  'rendering',
  'ready',
  'failed',
  'expired',
]);
export const articleBriefings = pgTable(
  'article_briefings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    editorialArticleId: uuid('editorial_article_id')
      .notNull()
      .unique()
      .references(() => editorialArticles.id, { onDelete: 'cascade' }),
    status: briefingStatusEnum('status').notNull().default('pending'),
    storyboard: jsonb('storyboard'),
    provider: varchar('provider', { length: 64 }),
    providerRenderId: varchar('provider_render_id', { length: 255 }),
    objectKey: text('object_key'),
    durationSeconds: integer('duration_seconds'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 64 }),
  },
  (table) => [
    index('article_briefings_status_expires_idx').on(
      table.status,
      table.expiresAt,
    ),
  ],
);

export const weeklyEditions = pgTable(
  'weekly_editions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    editorialTag: varchar('editorial_tag', { length: 32 }).notNull(),
    editionDate: varchar('edition_date', { length: 10 }).notNull(),
    items: jsonb('items').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('weekly_edition_tag_date_unique').on(
      table.editorialTag,
      table.editionDate,
    ),
  ],
);
