# RSS ingestion

## Current slice

This vertical slice turns operator-registered RSS 2.0 and Atom feeds into durable article metadata and publisher-provided feed summaries in PostgreSQL.

It intentionally does not fetch full article pages, rank stories, generate editorial summaries, or publish editions. Temporal orchestration is a later slice.

## Source registration

Sources are registered with the worker CLI and stored in PostgreSQL:

```bash
pnpm source:add -- \
  --name "AWS Architecture Blog" \
  --url "https://aws.amazon.com/blogs/architecture/" \
  --feed-url "https://aws.amazon.com/blogs/architecture/feed/" \
  --categories distributed-systems,software-architecture
```

Allowed categories are `distributed-systems`, `cybersecurity`, and `software-architecture`. Registering a source with an existing site URL updates its feed URL, categories, name, and enabled state.

## Fetch and parse behaviour

- Supports RSS 2.0 and Atom.
- Uses a 15-second request timeout and a 5 MB response-body limit.
- Accepts HTTP(S) feed URLs; HTTPS should be preferred.
- Manually follows at most five redirects and validates each target.
- Rejects localhost and feed hosts resolving to non-public IP ranges.
- Rejects XML containing a DOCTYPE or ENTITY declaration.
- Normalises article links by removing fragments and common tracking parameters while retaining meaningful query parameters.
- Ignores entries without a title or usable HTTP(S) article link.
- Deduplicates repeated canonical URLs within a single feed response.
- Extracts RSS description/content-encoded fields and Atom summary/content fields as publisher-provided feed summaries. HTML markup is reduced to plain text and the stored summary is capped at 6,000 characters.

## Persistence and idempotency

`raw_articles.canonical_url` has a unique database constraint. Inserts use conflict-safe persistence, so replaying a feed does not create duplicate rows. The repository reports how many entries were inserted and how many were already present.

Only feed metadata is stored: title, canonical URL, author, publication timestamp, a SHA-256 fingerprint derived from the normalised title and publication date, and the publisher-provided feed summary when available. Full article-page content is not fetched or stored by this slice.

The fingerprint is a lightweight grouping signal, not a cryptographic fingerprint of full article-body content. Canonical URL is the authoritative duplicate key.

## Worker behaviour

With `DATABASE_URL` configured, the worker:

1. Loads enabled sources with feed URLs.
2. Fetches and parses each source sequentially.
3. Persists new metadata and fills a missing summary when the feed later provides one.
4. Logs per-source counts and continues when an individual feed fails.
5. Repeats after the configured polling interval.

A database/source-registry failure fails the cycle and is retried on the next interval. `/healthz` reports process liveness. `/readyz` remains HTTP 503 until a database-backed cycle completes successfully.

For a one-off run, use `pnpm ingest:once`. Do not run multiple overlapping worker replicas against the same source set until distributed scheduling/leases are implemented; idempotent writes prevent duplicate rows, but replicas would still duplicate feed requests.

## Operational and security boundaries

The feed registry is an operator-controlled allowlist, not a public URL-fetch endpoint. Fetching also blocks local/private DNS destinations and revalidates redirects. This reduces SSRF risk, but DNS validation followed by a separate HTTP connection is not a complete defence against DNS rebinding; only register trusted publishers and run the worker with restricted egress.

Respect each publisher's terms and access permissions. This slice reads RSS/Atom feeds only; it does not bypass paywalls or scrape restricted article pages. Review source-specific retention and attribution requirements before expanding collection.
