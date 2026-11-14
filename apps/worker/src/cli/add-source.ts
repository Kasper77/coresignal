import { categories, type Category } from '@coresignal/domain';
import {
  createDatabase,
  createIngestionRepository,
} from '@coresignal/database';

function readArguments(args: string[]): Map<string, string> {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (!key?.startsWith('--')) continue;

    const value = args[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for ${key}`);
    }

    values.set(key.slice(2), value);
    index += 1;
  }

  return values;
}

function validateWebUrl(value: string, label: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${label} must use HTTP or HTTPS.`);
  }
  if (url.username || url.password) {
    throw new Error(`${label} must not contain credentials.`);
  }
  return url.toString();
}

async function main(): Promise<void> {
  const args = readArguments(process.argv.slice(2));
  const name = args.get('name');
  const siteUrl = args.get('url');
  const feedUrl = args.get('feed-url');
  const categoryValues = (args.get('categories') ?? '')
    .split(',')
    .map((category) => category.trim())
    .filter(Boolean);

  if (!name || !siteUrl || !feedUrl || categoryValues.length === 0) {
    throw new Error(
      'Usage: pnpm --filter @coresignal/worker source:add -- --name "AWS Architecture Blog" --url "https://aws.amazon.com/blogs/architecture/" --feed-url "https://aws.amazon.com/blogs/architecture/feed/" --categories distributed-systems,software-architecture',
    );
  }

  if (name.length > 255) {
    throw new Error('Source name must be 255 characters or fewer.');
  }

  const invalidCategories = categoryValues.filter(
    (category) => !categories.includes(category as Category),
  );
  if (invalidCategories.length > 0) {
    throw new Error(
      `Unsupported categories: ${invalidCategories.join(', ')}. Valid values: ${categories.join(', ')}`,
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createDatabase(databaseUrl);
  try {
    const repository = createIngestionRepository(db);
    await repository.addSource({
      name,
      url: validateWebUrl(siteUrl, 'Source URL'),
      feedUrl: validateWebUrl(feedUrl, 'Feed URL'),
      categories: categoryValues as Category[],
    });
    console.info(`Registered RSS source: ${name}`);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
