import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  isNotNull,
  lte,
  max,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type {
  Category,
  EditorialKeyInsight,
  EditorialPracticalTakeaway,
  EditorialSource,
} from '@coresignal/domain';
import { SCORING_VERSION } from '@coresignal/ranking';
import type { createDatabase } from './client.js';
import { priorityEditorialSource } from './editorial-source-priority.js';
import {
  articleScores,
  editorialArticles,
  publications,
  rawArticles,
  sources,
} from './schema.js';

type Database = ReturnType<typeof createDatabase>['db'];

export interface PublicationCandidate {
  editorialArticleId: string;
  headline: string;
  category: Category;
  sourceId: string;
  prioritySource?: boolean;
  score: number;
  publishedAt: Date | null;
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
  score: number;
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

function toPublishedArticle(row: PublishedArticleRow): PublishedArticle {
  return {
    ...row,
    keyInsights: row.keyInsights as EditorialKeyInsight[],
    practicalTakeaways: row.practicalTakeaways as EditorialPracticalTakeaway[],
    originalSource: row.originalSource as EditorialSource,
  };
}

export function createPublicationRepository(db: Database) {
  async function getEdition(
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
        score: articleScores.total,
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
      .innerJoin(
        articleScores,
        and(
          eq(articleScores.rawArticleId, rawArticles.id),
          eq(articleScores.scoringVersion, SCORING_VERSION),
        ),
      )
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

  return {
    async listCandidatesForEdition(
      minimumScore = 45,
      limit = 100,
    ): Promise<PublicationCandidate[]> {
      const publishedArticles = db
        .select({ editorialArticleId: publications.editorialArticleId })
        .from(publications);
      const publishedRawArticleIds = db
        .select({ rawArticleId: editorialArticles.rawArticleId })
        .from(publications)
        .innerJoin(
          editorialArticles,
          eq(publications.editorialArticleId, editorialArticles.id),
        );
      const now = new Date();
      const cutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

      return db
        .select({
          editorialArticleId: editorialArticles.id,
          headline: editorialArticles.headline,
          category: editorialArticles.category,
          sourceId: rawArticles.sourceId,
          prioritySource: sql<boolean>`${priorityEditorialSource()}`,
          score: articleScores.total,
          publishedAt: rawArticles.publishedAt,
        })
        .from(editorialArticles)
        .innerJoin(
          rawArticles,
          eq(editorialArticles.rawArticleId, rawArticles.id),
        )
        .innerJoin(sources, eq(rawArticles.sourceId, sources.id))
        .innerJoin(
          articleScores,
          and(
            eq(articleScores.rawArticleId, rawArticles.id),
            eq(articleScores.scoringVersion, SCORING_VERSION),
          ),
        )
        .where(
          and(
            eq(editorialArticles.status, 'validated'),
            eq(sources.enabled, true),
            or(
              priorityEditorialSource(),
              gte(articleScores.total, minimumScore),
            ),
            isNotNull(rawArticles.publishedAt),
            gte(rawArticles.publishedAt, cutoff),
            lte(rawArticles.publishedAt, now),
            notInArray(editorialArticles.id, publishedArticles),
            notInArray(rawArticles.id, publishedRawArticleIds),
          ),
        )
        .orderBy(
          desc(priorityEditorialSource()),
          desc(articleScores.total),
          desc(rawArticles.publishedAt),
          asc(editorialArticles.createdAt),
        )
        .limit(Math.min(Math.max(Math.floor(limit), 1), 250));
    },

    async getEdition(editionDate: Date): Promise<PublishedEdition | null> {
      return getEdition(editionDate);
    },

    async getLatestEdition(): Promise<PublishedEdition | null> {
      const [latest] = await db
        .select({ editionDate: max(publications.editionDate) })
        .from(publications)
        .where(gt(publications.position, 0));

      return latest?.editionDate ? getEdition(latest.editionDate) : null;
    },

    async listEditionDates(limit = 30): Promise<Date[]> {
      const rows = await db
        .selectDistinct({ editionDate: publications.editionDate })
        .from(publications)
        .where(gt(publications.position, 0))
        .orderBy(desc(publications.editionDate))
        .limit(Math.min(Math.max(Math.floor(limit), 1), 100));

      return rows.map((row) => row.editionDate);
    },

    async getPublishedArticle(
      editorialArticleId: string,
    ): Promise<PublishedArticle | null> {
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
          score: articleScores.total,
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
        .innerJoin(
          articleScores,
          and(
            eq(articleScores.rawArticleId, rawArticles.id),
            eq(articleScores.scoringVersion, SCORING_VERSION),
          ),
        )
        .where(
          and(
            eq(editorialArticles.id, editorialArticleId),
            eq(editorialArticles.status, 'published'),
          ),
        )
        .limit(1);

      return row ? toPublishedArticle(row) : null;
    },

    async publishEdition(
      editionDate: Date,
      editorialArticleIds: string[],
    ): Promise<{ created: boolean; edition: PublishedEdition | null }> {
      const created = await db.transaction(async (tx) => {
        const editionKey = editionDate.toISOString();
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${editionKey})::bigint)`,
        );

        const existingPositions = await tx
          .select({ position: publications.position })
          .from(publications)
          .where(
            and(
              eq(publications.editionDate, editionDate),
              gt(publications.position, 0),
            ),
          );
        let position =
          existingPositions.reduce(
            (highest, row) => Math.max(highest, row.position),
            0,
          ) + 1;
        if (position > 5) return false;
        const firstAvailablePosition = position;

        for (const editorialArticleId of editorialArticleIds.slice(
          0,
          6 - position,
        )) {
          const [eligible] = await tx
            .select({ id: editorialArticles.id })
            .from(editorialArticles)
            .where(
              and(
                eq(editorialArticles.id, editorialArticleId),
                eq(editorialArticles.status, 'validated'),
              ),
            )
            .limit(1);

          if (!eligible) continue;

          const [alreadyPublished] = await tx
            .select({ id: publications.id })
            .from(publications)
            .where(eq(publications.editorialArticleId, editorialArticleId))
            .limit(1);

          if (alreadyPublished) continue;

          const [inserted] = await tx
            .insert(publications)
            .values({
              editorialArticleId,
              editionDate,
              position,
            })
            .onConflictDoNothing()
            .returning({ id: publications.id });

          if (!inserted) continue;

          const [updated] = await tx
            .update(editorialArticles)
            .set({ status: 'published' })
            .where(
              and(
                eq(editorialArticles.id, editorialArticleId),
                eq(editorialArticles.status, 'validated'),
              ),
            )
            .returning({ id: editorialArticles.id });

          if (!updated) {
            throw new Error(
              `Could not mark editorial article ${editorialArticleId} as published.`,
            );
          }

          position += 1;
        }

        return position > firstAvailablePosition;
      });

      return {
        created,
        edition: await getEdition(editionDate),
      };
    },
  };
}

export type PublicationRepository = ReturnType<
  typeof createPublicationRepository
>;
