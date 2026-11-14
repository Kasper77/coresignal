# CoreSignal

**Engineering signal. Zero noise.**

CoreSignal is an automated daily engineering briefing for software engineers, focused on Distributed Systems, Cybersecurity, and Software Architecture.

The product curates a maximum of five high-quality articles per day. Each article distils the core idea, explains why it matters, highlights the key insights, and gives practical takeaways while linking and crediting the original source.

## Repository structure

- `apps/web` — Next.js public site and future admin surface
- `apps/worker` — background processing worker and RSS ingestion
- `packages/domain` — shared domain types
- `packages/database` — PostgreSQL schema and Drizzle migrations
- `packages/ingestion` — RSS 2.0 and Atom parsing and fetching
- `docs/` — architecture, delivery roadmap, ingestion design, and architecture decision records
- `infrastructure/terraform` — planned GCP infrastructure

## Getting started

Requirements: Node.js 22+ and pnpm 10+.

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Start PostgreSQL and apply the checked-in initial schema migration:

```bash
pnpm db:migrate
```

Run the worker separately:

```bash
pnpm worker:dev
```

The worker exposes:

- `GET /healthz` — process liveness
- `GET /readyz` — readiness, returns HTTP 503 until the first database-backed ingestion cycle succeeds

The worker polls configured feeds immediately on startup, then every 15 minutes by default. Set `INGESTION_INTERVAL_MS` to change the interval (minimum 10 seconds).

## Register and ingest an RSS source

```bash
pnpm source:add -- \
  --name "AWS Architecture Blog" \
  --url "https://aws.amazon.com/blogs/architecture/" \
  --feed-url "https://aws.amazon.com/blogs/architecture/feed/" \
  --categories distributed-systems,software-architecture
```

Run a single ingestion cycle on demand:

```bash
pnpm ingest:once
```

Source registration is an upsert by source URL. Re-running ingestion is safe: articles are deduplicated by canonical URL and the database enforces the uniqueness constraint.

See [docs/ingestion.md](docs/ingestion.md) for the current ingestion boundary and operational behaviour.

## Product principles

- Editorial quality beats filling the daily quota.
- Summaries are original, accurate, concise, and source-attributed.
- Publisher terms and access restrictions are respected.
- Retrieved source text is untrusted input.
- Publishing is automatic only after independent quality checks pass.

See the [delivery roadmap](docs/roadmap.md), [architecture](docs/architecture.md), and [ADRs](docs/adr/).
