import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';

const { DATABASE_URL, R2_PUBLIC_BASE_URL, RUNNER_TEMP, GITHUB_STEP_SUMMARY } =
  process.env;
if (
  !DATABASE_URL ||
  !R2_PUBLIC_BASE_URL ||
  !RUNNER_TEMP ||
  !GITHUB_STEP_SUMMARY
) {
  throw new Error(
    'Expected preview database, media URL, and GitHub Actions paths.',
  );
}
const sql = postgres(DATABASE_URL, { max: 1 });
try {
  const [article] = await sql`
    SELECT a.id, a.original_source->>'url' AS source_url, b.object_key, b.duration_seconds
    FROM editorial_articles a
    JOIN article_briefings b ON b.editorial_article_id = a.id
    JOIN publications p ON p.editorial_article_id = a.id
    WHERE b.status = 'ready' AND p.edition_date = ${process.env.EDITION_DATE}::date
      AND b.expires_at > now()
    ORDER BY p.position
    LIMIT 1
  `;
  if (
    !article?.object_key ||
    !article.source_url ||
    article.duration_seconds > 30
  ) {
    throw new Error('No playable briefing for a published article.');
  }
  const url = new URL(article.object_key, R2_PUBLIC_BASE_URL);
  const html = await readFile(
    new URL(`../out/articles/${article.id}/index.html`, import.meta.url),
    'utf8',
  );
  if (!html.includes('<video') || !html.includes(url.href)) {
    throw new Error(
      'The exported article does not have the expected video player.',
    );
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok)
    throw new Error(`R2 playback download failed (HTTP ${response.status}).`);
  const video = Buffer.from(await response.arrayBuffer());
  if (video.toString('ascii', 4, 8) !== 'ftyp')
    throw new Error('R2 did not return an MP4.');
  await writeFile(join(RUNNER_TEMP, 'm8-preview.mp4'), video);
  await appendFile(
    GITHUB_STEP_SUMMARY,
    `## M8 Sandbox preview\n\n[Watch ${article.duration_seconds}s MP4](${url.href}) · [Original article](${article.source_url})\n`,
  );
} finally {
  await sql.end({ timeout: 5 });
}
