import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDirectory = fileURLToPath(new URL('../out/', import.meta.url));
const requiredFiles = [
  'index.html',
  'archive/index.html',
  'about/index.html',
  'standalone/index.html',
  'briefings/mit-tech-review/index.html',
  'briefings/ai-frontier/index.html',
  'feed.xml',
  'robots.txt',
  'sitemap.xml',
];

function readOutput(relativePath) {
  const filePath = join(outputDirectory, relativePath);
  assert.ok(
    statSync(filePath).isFile(),
    `Missing static output: ${relativePath}`,
  );
  return readFileSync(filePath, 'utf8');
}

function listDirectories(relativePath) {
  const directory = join(outputDirectory, relativePath);
  if (!existsSync(directory)) return [];

  return readdirSync(directory).filter((entry) =>
    statSync(join(directory, entry)).isDirectory(),
  );
}

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
  });
}

requiredFiles.forEach(readOutput);

const homepage = readOutput('index.html');
const archive = readOutput('archive/index.html');
const about = readOutput('about/index.html');
const rss = readOutput('feed.xml');
const robots = readOutput('robots.txt');
const sitemap = readOutput('sitemap.xml');

assert.match(homepage, /CoreSignal/);
assert.match(archive, /The archive/);
assert.match(about, /Selection over volume/);
assert.ok(rss.includes('<rss version="2.0">'), 'RSS output is not RSS 2.0.');
assert.ok(
  robots.includes('sitemap.xml'),
  'robots.txt does not reference the sitemap.',
);
assert.ok(
  sitemap.includes('/about/'),
  'The About page is missing from the sitemap.',
);

const articleIds = listDirectories('articles');
const editionDates = listDirectories('editions');
const verifyCiFixture =
  process.env.CORESIGNAL_STATIC_EXPORT_CI_FIXTURE === 'true';
const requirePublishedContent =
  verifyCiFixture ||
  process.env.CORESIGNAL_REQUIRE_PUBLISHED_EDITION === 'true';

if (requirePublishedContent) {
  assert.ok(
    articleIds.length > 0,
    'No article routes were statically generated.',
  );
  assert.ok(
    editionDates.length > 0,
    'No edition routes were statically generated.',
  );

  let articleId;
  let editionDate;

  if (verifyCiFixture) {
    for (const tag of ['mit-tech-review', 'ai-frontier']) {
      const path = '/briefings/' + tag + '/2000-01-07/';
      assert.ok(homepage.includes(path));
      assert.ok(archive.includes(path));
      assert.ok(rss.includes(path));
      assert.ok(sitemap.includes(path));
      const weekly = readOutput(path.slice(1) + 'index.html');
      assert.ok(weekly.includes('Weekly fixture headline'));
      assert.match(
        weekly,
        /<section aria-label="Stories in this weekly edition" class="edition-list weekly-edition-list"><article class="edition-list-item"><span class="edition-list-number" aria-hidden="true">01<\/span><div class="weekly-insight-content">/,
        'Weekly story must occupy the readable content grid track.',
      );
      assert.ok(weekly.includes('7 January 2000'));
      const originalLabel =
        tag === 'mit-tech-review'
          ? 'Read original MIT Technology Review article'
          : 'Read original source';
      assert.ok(
        weekly.includes(
          'class="editorial-link weekly-source-link" href="https://example.com/fixture"',
        ),
        'Original source must be a visibly styled link to the original URL.',
      );
      assert.ok(weekly.includes(originalLabel));
      assert.ok(weekly.includes('Supporting evidence:'));
      assert.ok(
        weekly.includes(
          'class="editorial-link weekly-source-link" href="https://example.com/evidence"',
        ),
        'Supporting evidence must link separately to its source.',
      );
    }
    articleId = articleIds.find((id) =>
      readOutput(`articles/${id}/index.html`).includes(
        'Static export build fixture',
      ),
    );
    editionDate = editionDates.find((date) =>
      readOutput(`editions/${date}/index.html`).includes(
        'Static export build fixture',
      ),
    );

    assert.ok(articleId, 'The CI fixture article was not exported.');
    assert.ok(editionDate, 'The CI fixture edition was not exported.');

    assert.ok(homepage.includes('Static export build fixture'));
    const standaloneHeadline = 'Standalone article CI fixture';
    const standaloneId = articleIds.find((id) =>
      readOutput(`articles/${id}/index.html`).includes(standaloneHeadline),
    );
    assert.ok(standaloneId, 'The standalone fixture article was not exported.');
    assert.ok(homepage.includes(standaloneHeadline));
    assert.ok(readOutput('standalone/index.html').includes(standaloneHeadline));
    assert.ok(
      readOutput(`articles/${standaloneId}/index.html`).includes(
        '/standalone/',
      ),
    );
    assert.ok(sitemap.includes(standaloneId));
    assert.ok(!editionDates.includes('2000-01-02'));
    assert.ok(
      !readOutput(`editions/${editionDate}/index.html`).includes(
        standaloneHeadline,
      ),
    );
    assert.ok(!rss.includes(standaloneHeadline));
  } else {
    editionDate = [...editionDates].sort().at(-1);
    assert.ok(editionDate, 'No published edition date was exported.');

    const edition = readOutput(`editions/${editionDate}/index.html`);
    const articleLink = edition.match(/href="\/articles\/([^/"]+)\/?"/);
    articleId = articleLink?.[1];

    assert.ok(
      articleId && articleIds.includes(articleId),
      'The latest exported edition does not link to a generated article route.',
    );
  }

  const article = readOutput(`articles/${articleId}/index.html`);
  const edition = readOutput(`editions/${editionDate}/index.html`);
  const headline = article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.trim();

  assert.ok(headline, 'The exported article has no headline.');
  assert.match(article, /The big idea/);
  assert.match(article, /Practical takeaways/);
  assert.match(article, /Read the original/);
  assert.ok(
    edition.includes(headline),
    'The matching edition page does not contain the article headline.',
  );
  assert.ok(
    rss.includes(headline),
    'The RSS feed does not contain the exported edition article.',
  );
  assert.ok(sitemap.includes(articleId));
  assert.ok(sitemap.includes(editionDate));
}

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl) {
  const textExtensions = new Set([
    '.css',
    '.html',
    '.js',
    '.json',
    '.map',
    '.txt',
    '.xml',
  ]);

  listFiles(outputDirectory).forEach((file) => {
    if (!textExtensions.has(extname(file))) return;
    const relativePath = file.slice(outputDirectory.length);
    assert.ok(
      !readOutput(relativePath).includes(databaseUrl),
      `Database connection string leaked into ${relativePath}.`,
    );
  });
}

console.info(
  `Static output verified: ${articleIds.length} article route(s), ${editionDates.length} edition route(s).`,
);
