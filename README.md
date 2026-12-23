# CoreSignal

**Engineering signal. Zero noise.**

CoreSignal is an automated daily engineering briefing for software engineers,
focused on Distributed Systems, Cybersecurity, and Software Architecture.

The product curates a maximum of five high-quality articles per day. Each
article distils the core idea, explains why it matters, highlights the key
insights, and gives practical takeaways while linking and crediting the original
source.

[Read CoreSignal](https://coresignal.pages.dev) · [Contribute](CONTRIBUTING.md) · [Report a vulnerability](SECURITY.md) · [MIT license](LICENSE)

The live publication uses the [daily editorial pipeline](docs/daily-editorial-pipeline.md) and a static Cloudflare Pages deployment. For local development, start with a disposable database and the [development guide](docs/development.md). Commands that call AI or media providers may incur charges.

The MIT license covers the project code. Linked articles, feed content, trademarks and third-party media remain subject to their own terms. Check publisher permissions before republishing content or using it in generated videos.

## Repository structure

- `apps/web-static` — public static site built from published editions

- `apps/web` — Next.js public site and future admin surface
- `apps/worker` — background processing worker and RSS ingestion
- `packages/domain` — shared domain types
- `packages/database` — PostgreSQL schema and Drizzle migrations
- `packages/ingestion` — RSS 2.0 and Atom parsing and fetching
- `packages/ranking` — deterministic, versioned article scoring and candidate
  selection
- `packages/editorial` — OpenAI-backed structured editorial generation
- `docs/` — architecture, delivery roadmap, ranking evaluation, ingestion
  design, operational guidance, architecture diagrams, and ADRs
- `infrastructure/terraform` — planned GCP infrastructure

## Getting started

Use Node.js 24 and pnpm 10.22.0.

`pnpm install` also enables the repository's Prettier pre-commit hook. See the [development workflow](docs/development-workflow.md) for formatting and commit checks.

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

Generate editorial drafts for the highest-ranked eligible candidates:

```bash
pnpm editorial:once
```

Set `OPENAI_API_KEY` in `.env`; optionally set `OPENAI_MODEL`,
`OPENAI_VALIDATION_MODEL`, and `EDITORIAL_BATCH_SIZE`. Generation uses only
publisher-provided feed summaries with at least 100 words, does not fetch full
article pages, and skips summaries that are too short. Drafts are stored in
PostgreSQL and are idempotent per article and prompt version. Evidence anchors
are checked against the source summary; they are retained as provenance
metadata and are not meant for display.

The editorial command then runs independent quality gates: deterministic checks
for required sections, length, source attribution, duplicate content, and exact
evidence anchors, followed by a separate model review of factual support and
takeaway actionability. A failed draft gets at most one regeneration attempt.
Only drafts that pass validation move to `validated`; failed drafts move to
`rejected`. If the validator service is unavailable, the draft remains pending
and cannot be published. Run `pnpm validate:once` to validate drafts generated
before these quality gates were introduced.

Publish a daily edition from validated drafts:

```bash
pnpm publish:once
```

The command selects at most five validated articles above `RANKING_MINIMUM_SCORE`,
balances categories and publishers where possible, and is idempotent for an edition
date. Set `EDITION_DATE=YYYY-MM-DD` to publish or inspect a specific UTC date;
otherwise the current UTC date is used. Only validated drafts are eligible.

The public site reads published editions from PostgreSQL. It provides the latest
edition at `/`, an archive at `/archive`, dated editions at `/editions/YYYY-MM-DD`,
and individual articles at `/articles/{id}`.

## Durable daily pipeline

M6 adds Temporal orchestration around the existing ingestion, ranking, editorial,
validation, and publication services. Start a Temporal worker in a separate
long-running process:

```bash
pnpm workflow:worker
```

Start one pipeline for the current UTC date (or set `EDITION_DATE` to choose a
date):

```bash
pnpm workflow:start
```

Register the daily Temporal Schedule (default 06:00 UTC):

```bash
pnpm workflow:schedule
```

Configure `TEMPORAL_ADDRESS` and `TEMPORAL_NAMESPACE`; Temporal Cloud also
requires `TEMPORAL_API_KEY`. The worker requires `DATABASE_URL` and
`OPENAI_API_KEY`, and exposes `/healthz` and `/readyz` on `PORT`.
See [Temporal operations](docs/operations-temporal.md) for schedule, retry,
readiness, and shutdown behavior.

## Container images

Build the production web and Temporal worker images from the repository root:

```bash
docker build --file apps/web/Dockerfile --tag coresignal-web:local .
docker build --file apps/worker/Dockerfile --tag coresignal-worker:local .
```

The web image uses Next.js standalone output and listens on port 8080. The
worker image runs as the non-root `node` user, listens on port 8080 for
health checks, and requires `DATABASE_URL`, `OPENAI_API_KEY`,
`TEMPORAL_ADDRESS`, and `TEMPORAL_NAMESPACE` at runtime. Both images expose
`/healthz`; the web image's `/readyz` checks PostgreSQL, while the worker's
`/readyz` reports readiness after PostgreSQL and Temporal are connected and
the worker starts polling.

CI builds both images but does not push them to a registry. Registry publishing,
Cloud Run deployment, and production resources remain a later M6 step.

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

See the [delivery roadmap](docs/roadmap.md), [software architecture](docs/architecture.md),
[production deployment architecture](docs/deployment-architecture.md),
[ingestion documentation](docs/ingestion.md), and [ADRs](docs/adr/).

## Publish a standalone article

Use **Actions → CoreSignal — Standalone article → Run workflow** on `main`.
Provide a public HTTPS article or direct PDF link, select a category, and
confirm you have permission to fetch and process the source. Override the source title if needed.
Scanned PDFs, signed URLs, paywalls, and sign-in pages are unsupported.

Leave **publish** off to check extraction and editorial validation without
saving an article or deploying. Both validation and publishing use the existing
metered AI budget. Turn **publish** on to publish a passing article under
`/standalone/` and deploy; the workflow summary links to the article. A repeat
run for an already-published standalone URL rebuilds if needed without making a
second article. Input links and titles should be public, as the repository is
public. No source extracts or drafts are uploaded as Actions artifacts.
Standalone articles do not use slots in the daily edition or change its schedule.
