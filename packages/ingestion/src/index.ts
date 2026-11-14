import { lookup } from 'node:dns/promises';
import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { DiscoveredArticle } from '@coresignal/domain';

const MAX_FEED_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

export type ParsedFeedArticle = DiscoveredArticle;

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
    links.find((link) => link['@_rel'] === 'alternate') ??
    links.find((link) => !link['@_rel']) ??
    links[0];

  return alternate ? readText(alternate['@_href']) : undefined;
}

export function canonicalizeUrl(
  candidate: string,
  baseUrl: string,
): string | undefined {
  try {
    const url = new URL(candidate, baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (url.username || url.password) return undefined;

    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (
        normalizedKey.startsWith('utm_') ||
        ['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref_src'].includes(
          normalizedKey,
        )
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

function readSummary(
  entry: XmlRecord,
  format: 'rss' | 'atom',
): string | undefined {
  const raw =
    format === 'rss'
      ? (entry.encoded ?? entry.description ?? entry.content)
      : (entry.content ?? entry.summary);
  const source = readText(raw);
  if (!source) return undefined;

  const decoded = source
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, value: string) =>
      String.fromCodePoint(Number.parseInt(value, 10)),
    );

  const plainText = decoded
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 6000);

  return plainText || undefined;
}

function readRssLink(entry: XmlRecord): string | undefined {
  const link = readText(entry.link);
  if (link) return link;

  const guid = entry.guid;
  const guidIsPermalink =
    !isRecord(guid) ||
    String(guid['@_isPermaLink'] ?? 'true').toLowerCase() !== 'false';
  const guidValue = readText(guid);
  if (!guidIsPermalink || !guidValue) return undefined;

  try {
    const url = new URL(guidValue);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? guidValue
      : undefined;
  } catch {
    return undefined;
  }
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
    format === 'atom' ? readAtomLink(entry.link) : readRssLink(entry);
  if (!rawLink) return undefined;

  const canonicalUrl = canonicalizeUrl(rawLink, feedUrl);
  if (!canonicalUrl) return undefined;

  const publishedAt = parsePublishedDate(
    entry.pubDate ?? entry.published ?? entry.updated ?? entry.date,
  );
  const author = readAuthor(entry);
  const summary = readSummary(entry, format);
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
  if (summary) article.summary = summary;
  if (publishedAt) article.publishedAt = publishedAt;

  return article;
}

export function parseFeed(xml: string, feedUrl: string): ParsedFeedArticle[] {
  if (Buffer.byteLength(xml, 'utf8') > MAX_FEED_BYTES) {
    throw new Error('RSS feed exceeds the 5 MB size limit.');
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error(
      'RSS feeds containing a DOCTYPE or ENTITY declaration are not supported.',
    );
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

function isPrivateIpAddress(address: string): boolean {
  if (address.includes('.')) {
    const octets = address.split('.').map(Number);
    if (octets.length !== 4 || octets.some((part) => part < 0 || part > 255)) {
      return true;
    }
    const a = octets[0]!;
    const b = octets[1]!;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }

  const normalized = address.toLowerCase();
  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb') ||
    normalized.startsWith('ff') ||
    normalized.startsWith('2001:db8:')
  );
}

async function assertPublicFeedHost(url: URL): Promise<void> {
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

  if (isIP(url.hostname)) {
    if (isPrivateIpAddress(url.hostname)) {
      throw new Error('Feed URLs must resolve to a public IP address.');
    }
    return;
  }

  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (
    addresses.length === 0 ||
    addresses.some((address) => isPrivateIpAddress(address.address))
  ) {
    throw new Error('Feed URLs must resolve only to public IP addresses.');
  }
}

async function fetchFeedResponse(
  initialUrl: URL,
): Promise<{ response: Response; finalUrl: URL }> {
  let url = initialUrl;

  for (
    let redirectCount = 0;
    redirectCount <= MAX_REDIRECTS;
    redirectCount += 1
  ) {
    await assertPublicFeedHost(url);
    const response = await fetch(url, {
      headers: {
        accept:
          'application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
        'user-agent': 'CoreSignal/0.1 RSS ingestion',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (response.status < 300 || response.status >= 400) {
      return { response, finalUrl: url };
    }

    const location = response.headers.get('location');
    if (!location) {
      throw new Error('Feed redirect did not include a Location header.');
    }
    if (redirectCount === MAX_REDIRECTS) {
      throw new Error('Feed exceeded the maximum of five redirects.');
    }

    url = new URL(location, url);
  }

  throw new Error('Feed redirect limit exceeded.');
}

async function readBoundedBody(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_FEED_BYTES) {
    throw new Error('RSS feed exceeds the 5 MB size limit.');
  }
  if (!response.body) throw new Error('Feed response did not contain a body.');

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_FEED_BYTES) {
        await reader.cancel();
        throw new Error('RSS feed exceeds the 5 MB size limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    throw new Error('Feed response is not valid UTF-8.');
  }
}

export async function fetchAndParseFeed(
  feedUrl: string,
): Promise<ParsedFeedArticle[]> {
  let initialUrl: URL;
  try {
    initialUrl = new URL(feedUrl);
  } catch {
    throw new Error(`Invalid feed URL: ${feedUrl}`);
  }

  const { response, finalUrl } = await fetchFeedResponse(initialUrl);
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
    throw new Error(
      `Feed returned an unsupported content type: ${contentType}`,
    );
  }

  const xml = await readBoundedBody(response);
  return parseFeed(xml, finalUrl.toString());
}
