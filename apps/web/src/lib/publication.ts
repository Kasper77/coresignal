import {
  createDatabase,
  createPublicationRepository,
} from '@coresignal/database';
import type {
  PublishedArticle,
  PublishedEdition,
  PublicationRepository,
} from '@coresignal/database';

async function withRepository<T>(
  action: (repository: PublicationRepository) => Promise<T>,
): Promise<T | null> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return null;

  const { client, db } = createDatabase(databaseUrl);
  try {
    return await action(createPublicationRepository(db));
  } finally {
    await client.end({ timeout: 5 });
  }
}

function parseEditionDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

export async function getLatestEdition(): Promise<PublishedEdition | null> {
  return withRepository((repository) => repository.getLatestEdition());
}

export async function getEdition(
  dateValue: string,
): Promise<PublishedEdition | null> {
  const editionDate = parseEditionDate(dateValue);
  if (!editionDate) return null;

  return withRepository((repository) => repository.getEdition(editionDate));
}

export async function getEditionDates(): Promise<Date[]> {
  const dates = await withRepository((repository) =>
    repository.listEditionDates(50),
  );
  return dates ?? [];
}

export async function getPublishedArticle(
  id: string,
): Promise<PublishedArticle | null> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return null;
  }

  return withRepository((repository) => repository.getPublishedArticle(id));
}
