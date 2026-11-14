# CoreSignal

**Engineering signal. Zero noise.**

CoreSignal is an automated daily engineering briefing for software engineers,
focused on Distributed Systems, Cybersecurity, and Software Architecture.

The product curates a maximum of five high-quality articles per day. Each
article distils the core idea, explains why it matters, highlights the key
insights, and gives practical takeaways while linking and crediting the original
source.

## Repository structure

- `apps/web` — Next.js public site and future admin surface
- `apps/worker` — background processing worker and RSS ingestion
- `packages/domain` — shared domain types
- `packages/database` — PostgreSQL schema and Drizzle migrations
- `packages/ingestion` — RSS 2.0 and Atom parsing and fetching
- `packages/ranking` — deterministic, versioned article scoring and candidate
  selection
- `docs/` — architecture, delivery roadmap, ranking evaluation, ingestion
  design, and ADRs
- `infrastructure/terraform` — planned GCP infrastructure

## Getting started

Requirements: Node.js 22+ and pnpm 10+.

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Start PostgreSQL and apply the checked-in schema migrations:

```bash
pnpm db:migrate
```

Run the worker separately:

```bash
pnpm worker:dev
```

The worker exposes:

- `GET /healthz` — process liveness
- `GET /readyz` — readiness, returns HTTP 503 until the first database-backed
  ingestion cycle succeeds

The worker polls configured feeds immediately on startup, then every 15 minutes
by default. Set `INGESTION_INTERVAL_MS` to change the interval (minimum 10
seconds).

## Register, ingest, and rank

Register an approved RSS source:

```bash
pnpm source:add -- \
  --name "AWS Architecture Blog" \
  --url "https://aws.amazon.com/blogs/architecture/" \
  --feed-url "https://aws.amazon.com/blogs/architecture/feed/" \
  --categories distributed-systems,software-architecture
```

Ingest sources once:

```bash
pnpm ingest:once
```

Score newly discovered articles and print the highest-ranked candidates:

```bash
pnpm rank:once
```

The initial `heuristic-v1` ranker uses title and publisher-provided feed
summaries only. Its five dimensions are relevance (30%), practical applicability
(25%), novelty (20%), technical depth (15%), and industry impact (10%). Every
score stores its dimension breakdown, matched-signal rationale, and scoring
version. The default candidate threshold is 45; override it with
`RANKING_MINIMUM_SCORE`.

The ranker is a transparent baseline, not an AI assessment of the full article.
Use [the ranking evaluation set](docs/ranking-evaluation.md) to review false
positives and false negatives before relying on it for editorial decisions.

Article metadata and the publisher-provided feed summary are stored; full
article pages are not fetched or copied.

## Product principles

- Editorial quality beats filling the daily quota.
- Summaries are original, accurate, concise, and source-attributed.
- Publisher terms and access restrictions are respected.
- Retrieved source text is untrusted input.
- Publishing is automatic only after independent quality checks pass.

See the [delivery roadmap](docs/roadmap.md), [architecture](docs/architecture.md),
[ingestion documentation](docs/ingestion.md), and [ADRs](docs/adr/).
