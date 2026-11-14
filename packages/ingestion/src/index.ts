import { createHash } from 'node:crypto';
import { XMLParser, XMLValidator } from 'fast-xml-parser';

const MAX_FEED_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;

export interface ParsedFeedArticle {
  title: string;
  canonicalUrl: string;
  contentFingerprint: string;
  author?: string;
  publishedAt?: Date;
}

export interface FeedSource {
  id: string;
  name: string;
  feedUrl: string;
}

type XmlRecord = Record<string, unknown>;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
});

function isRecord(value: unknown): value is XmlRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function readText(value: unknown): string | undefined {
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value).trim();
    return text.length > 0 ? text : undefined;
  }

  if (isRecord(value) && '#text' in value) {
    return readText(value['#text']);
  }

  return undefined;
}

function readAtomLink(value: unknown): string | undefined {
  const links = asArray(value).filter(isRecord);
  const alternate =
    links.find((link) => link['@_rel'] === 'alternate') ?? links[0];

  return alternate ? readText(alternate['@_href']) : undefined;
}

function canonicalizeUrl(candidate: string, baseUrl: string): string | undefined {
  try {
    const url = new URL(candidate, baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (url.username || url.password) return undefined;

    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (
        normalizedKey.startsWith('utm_') ||
        ['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref_src'].includes(normalizedKey)
      ) {
        url.searchParams.delete(key);
      }
    }

    return url.toString();
  } catch {
    return undefined;
  }
}

function parsePublishedDate(value: unknown): Date | undefined {
  const raw = readText(value);
  if (!raw) return undefined;

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function readAuthor(entry: XmlRecord): string | undefined {
  const author = entry.creator ?? entry.author;
  if (isRecord(author)) {
    return readText(author.name) ?? readText(author.email);
  }
  return readText(author);
}

function readEntry(
  entry: unknown,
  format: 'rss' | 'atom',
  feedUrl: string,
): ParsedFeedArticle | undefined {
  if (!isRecord(entry)) return undefined;

  const title = readText(entry.title);
  if (!title) return undefined;

  const rawLink =
    format === 'atom'
      ? readAtomLink(entry.link)
      : readText(entry.link) ?? readText(entry.guid);
  if (!rawLink) return undefined;

  const canonicalUrl = canonicalizeUrl(rawLink, feedUrl);
  if (!canonicalUrl) return undefined;

  const publishedAt = parsePublishedDate(
    entry.pubDate ?? entry.published ?? entry.updated ?? entry.date,
  );
  const author = readAuthor(entry);
  const fingerprintInput = [
    title.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim(),
    publishedAt?.toISOString().slice(0, 10) ?? '',
  ].join('\n');

  const article: ParsedFeedArticle = {
    title,
    canonicalUrl,
    contentFingerprint: createHash('sha256')
      .update(fingerprintInput)
      .digest('hex'),
  };

  if (author) article.author = author;
  if (publishedAt) article.publishedAt = publishedAt;

  return article;
}

export function parseFeed(
  xml: string,
  feedUrl: string,
): ParsedFeedArticle[] {
  if (Buffer.byteLength(xml, 'utf8') > MAX_FEED_BYTES) {
    throw new Error('RSS feed exceeds the 5 MB size limit.');
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('RSS feeds containing a DOCTYPE or ENTITY declaration are not supported.');
  }

  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new Error(
      `Invalid RSS/Atom XML: ${validation.err.msg} at line ${validation.err.line}`,
    );
  }

  const document: unknown = xmlParser.parse(xml);
  if (!isRecord(document)) {
    throw new Error('Unsupported RSS/Atom document.');
  }

  const rss = document.rss;
  const atom = document.feed;
  let entries: unknown[];
  let format: 'rss' | 'atom';

  if (isRecord(rss) && isRecord(rss.channel)) {
    entries = asArray(rss.channel.item);
    format = 'rss';
  } else if (isRecord(atom)) {
    entries = asArray(atom.entry);
    format = 'atom';
  } else {
    throw new Error('Feed is neither RSS 2.0 nor Atom.');
  }

  const uniqueByUrl = new Map<string, ParsedFeedArticle>();
  for (const entry of entries) {
    const article = readEntry(entry, format, feedUrl);
    if (article && !uniqueByUrl.has(article.canonicalUrl)) {
      uniqueByUrl.set(article.canonicalUrl, article);
    }
  }

  return [...uniqueByUrl.values()];
}

function assertFeedUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid feed URL: ${value}`);
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Feed URLs must use HTTP or HTTPS.');
  }
  if (url.username || url.password) {
    throw new Error('Feed URLs must not contain credentials.');
  }
  if (
    url.hostname === 'localhost' ||
    url.hostname.endsWith('.localhost') ||
    url.hostname.endsWith('.local')
  ) {
    throw new Error('Local feed URLs are not allowed.');
  }

  return url;
}

export async function fetchAndParseFeed(
  feedUrl: string,
): Promise<ParsedFeedArticle[]> {
  const url = assertFeedUrl(feedUrl);
  const response = await fetch(url, {
    headers: {
      accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
      'user-agent': 'CoreSignal/0.1 RSS ingestion',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Feed request failed with HTTP ${response.status}.`);
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (
    contentType &&
    !contentType.includes('xml') &&
    !contentType.includes('rss') &&
    !contentType.includes('atom') &&
    !contentType.includes('text/plain')
  ) {
    throw new Error(`Feed returned an unsupported content type: ${contentType}`);
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_FEED_BYTES) {
    throw new Error('RSS feed exceeds the 5 MB size limit.');
  }

  const xml = await response.text();
  return parseFeed(xml, url.toString());
}
