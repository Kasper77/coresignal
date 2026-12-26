import { and, asc, desc, eq, gt, lt, max, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type {
  Category,
  EditorialKeyInsight,
  EditorialPracticalTakeaway,
  EditorialSource,
} from '@coresignal/domain';
import { MAX_BRIEFING_DURATION_SECONDS } from '../../../../packages/domain/src/article-briefing';
import * as schema from '../../../../packages/database/src/schema';

const {
  articleBriefings,
  editorialArticles,
  publications,
  rawArticles,
  sources,
} = schema;

function createWebDatabase(connectionString: string) {
  // Reuse one bounded pool per process. Static generation can request many
  // pages concurrently; creating a client for every read exhausts Supabase's
  // session-mode connection limit.
  const client = postgres(connectionString, {
    prepare: false,
    max: 1,
    idle_timeout: 5,
    connect_timeout: 10,
  });
  const db = drizzle(client, { schema });
  return { client, db };
}

type WebDatabase = ReturnType<typeof createWebDatabase>;
type Database = WebDatabase['db'];

const databases = new Map<string, WebDatabase>();

function getWebDatabase(connectionString: string): WebDatabase {
  let database = databases.get(connectionString);
  if (!database) {
    database = createWebDatabase(connectionString);
    databases.set(connectionString, database);
  }
  return database;
}

export interface PublishedArticle {
  id: string;
  position: number;
  headline: string;
  category: Category;
  bigIdea: string;
  whyItMatters: string;
  keyInsights: EditorialKeyInsight[];
  practicalTakeaways: EditorialPracticalTakeaway[];
  originalSource: EditorialSource;
  wordCount: number;
  readingTimeMinutes: number;
  sourceName: string;
  canonicalUrl: string;
  editionDate: Date;
  publishedAt: Date;
}

export interface PublishedEdition {
  editionDate: Date;
  articles: PublishedArticle[];
}

type PublishedArticleRow = Omit<
  PublishedArticle,
  'keyInsights' | 'practicalTakeaways' | 'originalSource'
> & {
  keyInsights: unknown;
  practicalTakeaways: unknown;
  originalSource: unknown;
};

async function withDatabase<T>(
  action: (db: Database) => Promise<T>,
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): Promise<T | null> {
  if (!databaseUrl) return null;

  const { db } = getWebDatabase(databaseUrl);
  return action(db);
}

export async function isDatabaseReady(
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): Promise<boolean> {
  if (!databaseUrl) return false;

  try {
    const result = await withDatabase(async (db) => {
      await db.execute(sql`select 1`);
      return true;
    }, databaseUrl);
    return result === true;
  } catch {
    return false;
  }
}

export function parseEditionDate(value: string): Date | null {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

function toPublishedArticle(article: PublishedArticleRow): PublishedArticle {
  return {
    ...article,
    keyInsights: article.keyInsights as EditorialKeyInsight[],
    practicalTakeaways:
      article.practicalTakeaways as EditorialPracticalTakeaway[],
    originalSource: article.originalSource as EditorialSource,
  };
}

export interface ArticleBriefing {
  playbackUrl: string;
  durationSeconds: number;
  expiresAtMs: number;
}

export async function getPublishedArticleBriefing(
  id: string,
): Promise<ArticleBriefing | null> {
  const configuredBase = process.env.R2_PUBLIC_BASE_URL;
  if (!configuredBase || !URL.canParse(configuredBase)) return null;
  const base = new URL(configuredBase);
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    return null;
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';

  try {
    return await withDatabase(async (db) => {
      const [briefing] = await db
        .select({
          objectKey: articleBriefings.objectKey,
          durationSeconds: articleBriefings.durationSeconds,
          expiresAt: articleBriefings.expiresAt,
        })
        .from(articleBriefings)
        .where(
          and(
            eq(articleBriefings.editorialArticleId, id),
            eq(articleBriefings.status, 'ready'),
            gt(articleBriefings.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (
        !briefing ||
        !briefing.objectKey ||
        !briefing.expiresAt ||
        !briefing.durationSeconds ||
        briefing.durationSeconds < 1 ||
        briefing.durationSeconds > MAX_BRIEFING_DURATION_SECONDS
      ) {
        return null;
      }

      const parts = briefing.objectKey.split('/');
      if (parts.some((part) => !part || part === '.' || part === '..'))
        return null;
      const playbackUrl = new URL(
        parts.map(encodeURIComponent).join('/'),
        base,
      );
      return {
        playbackUrl: playbackUrl.href,
        durationSeconds: briefing.durationSeconds,
        expiresAtMs: briefing.expiresAt.getTime(),
      };
    });
  } catch {
    // An unavailable briefing table or lookup must not hide the article.
    console.warn('Unable to load article briefing metadata.');
    return null;
  }
}

async function getEditionFromDatabase(
  db: Database,
  editionDate: Date,
): Promise<PublishedEdition | null> {
  const rows = await db
    .select({
      id: editorialArticles.id,
      position: publications.position,
      headline: editorialArticles.headline,
      category: editorialArticles.category,
      bigIdea: editorialArticles.bigIdea,
      whyItMatters: editorialArticles.whyItMatters,
      keyInsights: editorialArticles.keyInsights,
      practicalTakeaways: editorialArticles.practicalTakeaways,
      originalSource: editorialArticles.originalSource,
      wordCount: editorialArticles.wordCount,
      readingTimeMinutes: editorialArticles.readingTimeMinutes,
      sourceName: sources.name,
      canonicalUrl: rawArticles.canonicalUrl,
      editionDate: publications.editionDate,
      publishedAt: publications.publishedAt,
    })
    .from(publications)
    .innerJoin(
      editorialArticles,
      eq(publications.editorialArticleId, editorialArticles.id),
    )
    .innerJoin(rawArticles, eq(editorialArticles.rawArticleId, rawArticles.id))
    .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
    .where(
      and(
        eq(publications.editionDate, editionDate),
        gt(publications.position, 0),
        eq(editorialArticles.status, 'published'),
      ),
    )
    .orderBy(asc(publications.position));

  if (rows.length === 0) return null;

  return {
    editionDate,
    articles: rows.map((row) => toPublishedArticle(row)),
  };
}

export async function getLatestEdition(): Promise<PublishedEdition | null> {
  return withDatabase(async (db) => {
    const [latest] = await db
      .select({ editionDate: max(publications.editionDate) })
      .from(publications)
      .where(gt(publications.position, 0));

    return latest?.editionDate
      ? getEditionFromDatabase(db, latest.editionDate)
      : null;
  });
}

export async function getEdition(
  dateValue: string,
): Promise<PublishedEdition | null> {
  const editionDate = parseEditionDate(dateValue);
  if (!editionDate) return null;

  return withDatabase((db) => getEditionFromDatabase(db, editionDate));
}

export async function getPublishedArticleIds(): Promise<string[]> {
  const ids = await withDatabase(async (db) => {
    const rows = await db
      .select({ id: editorialArticles.id })
      .from(publications)
      .innerJoin(
        editorialArticles,
        eq(publications.editorialArticleId, editorialArticles.id),
      )
      .where(eq(editorialArticles.status, 'published'))
      .orderBy(desc(publications.editionDate), asc(publications.position));

    return rows.map((row) => row.id);
  });

  return ids ?? [];
}

export async function getEditionDates(): Promise<Date[]> {
  const dates = await withDatabase(async (db) => {
    const rows = await db
      .selectDistinct({ editionDate: publications.editionDate })
      .from(publications)
      .where(gt(publications.position, 0))
      .orderBy(desc(publications.editionDate))
      .limit(50);

    return rows.map((row) => row.editionDate);
  });

  return dates ?? [];
}

export async function getPublishedArticle(
  id: string,
): Promise<PublishedArticle | null> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return null;
  }

  return withDatabase(async (db) => {
    const [row] = await db
      .select({
        id: editorialArticles.id,
        position: publications.position,
        headline: editorialArticles.headline,
        category: editorialArticles.category,
        bigIdea: editorialArticles.bigIdea,
        whyItMatters: editorialArticles.whyItMatters,
        keyInsights: editorialArticles.keyInsights,
        practicalTakeaways: editorialArticles.practicalTakeaways,
        originalSource: editorialArticles.originalSource,
        wordCount: editorialArticles.wordCount,
        readingTimeMinutes: editorialArticles.readingTimeMinutes,
        sourceName: sources.name,
        canonicalUrl: rawArticles.canonicalUrl,
        editionDate: publications.editionDate,
        publishedAt: publications.publishedAt,
      })
      .from(publications)
      .innerJoin(
        editorialArticles,
        eq(publications.editorialArticleId, editorialArticles.id),
      )
      .innerJoin(
        rawArticles,
        eq(editorialArticles.rawArticleId, rawArticles.id),
      )
      .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
      .where(
        and(
          eq(editorialArticles.id, id),
          eq(editorialArticles.status, 'published'),
        ),
      )
      .limit(1);

    return row ? toPublishedArticle(row) : null;
  });
}

export async function getStandaloneArticles(limit = 50) {
  return (
    (await withDatabase((db) =>
      db
        .select({
          id: editorialArticles.id,
          headline: editorialArticles.headline,
          bigIdea: editorialArticles.bigIdea,
          publishedAt: publications.publishedAt,
        })
        .from(publications)
        .innerJoin(
          editorialArticles,
          eq(publications.editorialArticleId, editorialArticles.id),
        )
        .where(
          and(
            lt(publications.position, 0),
            eq(editorialArticles.status, 'published'),
          ),
        )
        .orderBy(desc(publications.publishedAt), asc(editorialArticles.id))
        .limit(limit),
    )) ?? []
  );
}

export async function getWeeklyEditions(): Promise<
  import('@coresignal/domain').WeeklyEdition[]
> {
  // Before the additive migration deploys, preserve existing daily and standalone pages.
  try {
    return (
      (await withDatabase(async (db) => {
        const rows = await db
          .select()
          .from(schema.weeklyEditions)
          .orderBy(
            desc(schema.weeklyEditions.editionDate),
            desc(schema.weeklyEditions.publishedAt),
          );
        return rows.map((row) => ({
          editorialTag:
            row.editorialTag as import('@coresignal/domain').WeeklyEditorialTag,
          editionDate: row.editionDate,
          publishedAt: row.publishedAt,
          items: row.items as import('@coresignal/domain').WeeklyItem[],
        }));
      })) ?? []
    );
  } catch (error) {
    // Only the missing additive table is tolerated during rollout.
    const cause = (error as { cause?: { code?: string } }).cause;
    if (
      cause?.code === '42P01' ||
      (error as { code?: string }).code === '42P01'
    )
      return [];
    throw error;
  }
}
