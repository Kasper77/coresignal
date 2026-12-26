import {
  getEdition,
  getEditionDates,
  getWeeklyEditions,
} from '../../../../web/src/lib/publication';
import { getSiteUrl } from '../../lib/site-url';

export const dynamic = 'force-static';

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (character) => {
    const entities: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return entities[character] ?? character;
  });
}

export async function GET(): Promise<Response> {
  const siteUrl = getSiteUrl();
  const editionDates = await getEditionDates();
  const editions = await Promise.all(
    editionDates.map((date) => getEdition(date.toISOString().slice(0, 10))),
  );
  const articles = editions
    .filter((edition) => edition !== null)
    .flatMap((edition) => edition.articles)
    .sort(
      (left, right) => right.publishedAt.getTime() - left.publishedAt.getTime(),
    )
    .slice(0, 50);

  const weekly = await getWeeklyEditions();
  const items = articles
    .map((article) => {
      const articleUrl = new URL(`/articles/${article.id}/`, siteUrl);
      return [
        '<item>',
        `<title>${escapeXml(article.headline)}</title>`,
        `<link>${escapeXml(articleUrl.toString())}</link>`,
        `<guid isPermaLink="true">${escapeXml(articleUrl.toString())}</guid>`,
        `<pubDate>${article.publishedAt.toUTCString()}</pubDate>`,
        `<description>${escapeXml(article.bigIdea)}</description>`,
        `<category>Daily Engineering</category>`,
        `<category>${escapeXml(article.category)}</category>`,
        [
          `<source url="${escapeXml(article.originalSource.url)}">`,
          escapeXml(article.originalSource.publisher),
          '</source>',
        ].join(''),
        '</item>',
      ].join('');
    })
    .join('');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    '<title>CoreSignal — Engineering signal. Zero noise.</title>',
    `<link>${escapeXml(new URL('/', siteUrl).toString())}</link>`,
    '<description>A daily, curated engineering briefing.</description>',
    '<language>en-ie</language>',
    ...weekly.slice(0, 20).map((e) => {
      const url = new URL(
        '/briefings/' + e.editorialTag + '/' + e.editionDate + '/',
        siteUrl,
      ).toString();
      const label =
        e.editorialTag === 'ai-frontier' ? 'AI Frontier' : 'MIT Tech Review';
      return (
        '<item><title>' +
        label +
        ' · ' +
        e.editionDate +
        '</title><link>' +
        escapeXml(url) +
        '</link><guid isPermaLink="true">' +
        escapeXml(url) +
        '</guid><pubDate>' +
        e.publishedAt.toUTCString() +
        '</pubDate><description>' +
        escapeXml(e.items.map((i) => i.headline).join('; ')) +
        '</description><category>' +
        label +
        '</category>' +
        [...new Set(e.items.map((i) => i.category))]
          .map((c) => '<category>' + escapeXml(c) + '</category>')
          .join('') +
        '</item>'
      );
    }),
    items,
    '</channel></rss>',
  ].join('');

  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
