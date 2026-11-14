import { describe, expect, it } from 'vitest';
import { canonicalizeUrl, parseFeed } from '../packages/ingestion/src/index';

describe('RSS and Atom parsing', () => {
  it('parses RSS metadata and bounded feed summary, strips tracking parameters, and deduplicates URLs', () => {
    const xml = `<?xml version="1.0"?>
      <rss version="2.0">
        <channel>
          <title>Example Engineering</title>
          <item>
            <title>Reliable distributed systems</title>
            <link>https://example.com/posts/reliability?utm_source=newsletter&amp;keep=1#section</link>
            <description><![CDATA[<p>Learn how <strong>replication</strong> and failover improve reliability.</p>]]></description>
            <author>editor@example.com</author>
            <pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate>
          </item>
          <item>
            <title>Reliable distributed systems</title>
            <link>https://example.com/posts/reliability?keep=1</link>
            <pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate>
          </item>
          <item>
            <title>Non-permalink GUID is not an article URL</title>
            <guid isPermaLink="false">internal-id-123</guid>
          </item>
        </channel>
      </rss>`;

    const articles = parseFeed(xml, 'https://example.com/feed.xml');

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      title: 'Reliable distributed systems',
      canonicalUrl: 'https://example.com/posts/reliability?keep=1',
      author: 'editor@example.com',
      summary: 'Learn how replication and failover improve reliability.',
    });
    expect(articles[0]?.publishedAt?.toISOString()).toBe(
      '2026-11-02T10:00:00.000Z',
    );
    expect(articles[0]?.contentFingerprint).toMatch(/^[a-f0-9]{64}$/);
  });

  it('parses Atom alternate links, author names, and summary text', () => {
    const xml = `<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Engineering Notes</title>
        <entry>
          <id>tag:example.com,2026:entry-1</id>
          <title>Practical architecture</title>
          <link rel="self" href="https://example.com/api/entry-1" />
          <link rel="alternate" href="/posts/practical-architecture" />
          <author><name>Jane Engineer</name></author>
          <summary>Design practical service boundaries.</summary>
          <updated>2026-11-03T08:30:00Z</updated>
        </entry>
      </feed>`;

    const articles = parseFeed(xml, 'https://example.com/atom.xml');

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      title: 'Practical architecture',
      canonicalUrl: 'https://example.com/posts/practical-architecture',
      author: 'Jane Engineer',
      summary: 'Design practical service boundaries.',
    });
  });

  it('rejects malformed XML and external entity declarations', () => {
    expect(() =>
      parseFeed('<rss><channel></rss>', 'https://example.com/feed.xml'),
    ).toThrow(/Invalid RSS\/Atom XML/);
    expect(() =>
      parseFeed(
        '<!DOCTYPE rss [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><rss/>',
        'https://example.com/feed.xml',
      ),
    ).toThrow(/DOCTYPE or ENTITY/);
  });

  it('preserves meaningful query parameters while removing tracking noise', () => {
    expect(
      canonicalizeUrl(
        'https://example.com/post?campaign=core&utm_medium=email&fbclid=abc#top',
        'https://example.com/feed.xml',
      ),
    ).toBe('https://example.com/post?campaign=core');
  });
});
