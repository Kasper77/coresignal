# CoreSignal architecture

## Product

CoreSignal publishes a daily English-language briefing for working software engineers. It covers Distributed Systems, Cybersecurity, and Software Architecture. An edition contains at most five articles; quality takes priority over filling slots.

Each article is an original, concise editorial summary (ideally 400–700 words, always under 1,000) with a big idea, why it matters, key insights, at least three source-derived practical takeaways, and attribution/link to the original.

## Current software architecture (M7)

![CoreSignal software architecture](diagrams/software-architecture.svg)

The current implementation is a TypeScript-first modular monorepo. The Node.js/TypeScript worker runs the editorial pipeline; the Next.js static-site application builds the public publication. Shared workspace packages provide domain types, PostgreSQL access, ingestion, ranking, and editorial capabilities. This is a modular monolith, not a collection of independently deployed microservices.

The current data path is: approved RSS/Atom feeds and permitted publisher APIs → source registration and ingestion → normalization and deduplication → ranking and eligibility filters → OpenAI editorial generation → independent deterministic and model validation → daily edition publication → static Next.js build → Cloudflare Pages.

Supabase-hosted PostgreSQL is the source of truth for sources, articles, scores, editorial drafts and state, AI usage, and publication records. The public static site reads published content at build time; browsers receive static files and do not connect directly to PostgreSQL.

The shared packages are `@coresignal/domain`, `@coresignal/database`, `@coresignal/ingestion`, `@coresignal/ranking`, and `@coresignal/editorial`. They are monorepo modules, not separately deployed services.

See [Production deployment architecture](deployment-architecture.md) for the current end-to-end production topology.

## System shape

A TypeScript-first modular monorepo contains independently deployed web and worker applications. It starts as a modular monolith, not a collection of microservices.

- **Web:** Next.js application, including the public publication and initial admin surface.
- **Worker:** Node.js background process for ingestion and editorial workflows.
- **Domain:** Shared business types and invariants.
- **Database:** PostgreSQL is the source of truth; Drizzle manages schema and migrations.
- **Workflow orchestration:** Temporal coordinates the daily pipeline through durable Workflows and Activities; Temporal Schedules trigger daily editions. Temporal Cloud is the intended production service.
- **AI:** OpenAI API is used behind an application-owned editorial interface. Prompts are versioned; generated output is validated independently.
- **Hosting:** Google Cloud Run for web and workers; Cloud SQL for PostgreSQL. Terraform defines infrastructure.

## Data flow

Approved RSS/Atom feeds and permitted publisher APIs/content → normalized raw article metadata/content → deduplication and clustering → relevance/ranking → editorial generation → independent quality validation → scheduled edition selection → publication.

PostgreSQL remains the system of record. Search begins with PostgreSQL full-text search; vector search is deferred until evidence justifies it.

## Editorial ranking

Initial score weights are hypotheses to calibrate against a hand-labelled evaluation set:

| Dimension               | Weight |
| ----------------------- | -----: |
| Relevance               |    30% |
| Practical applicability |    25% |
| Novelty/originality     |    20% |
| Technical depth         |    15% |
| Industry impact         |    10% |

Scores are 0–100. Selection must also enforce topic/source diversity and duplicate suppression. Five is a hard daily maximum, not a target.

## Daily editions and public delivery

The publication worker selects only editorial articles in the `validated` state and above the ranking threshold. It chooses at most five, preferring category and publisher diversity while preserving score ordering within equal diversity. A daily edition is represented by publication rows sharing a UTC edition date; each article can be published only once. Publication is transactional and guarded by a per-date advisory lock so concurrent or repeated runs cannot create duplicate positions or partial editions.

The public Next.js application reads only rows whose editorial status is `published`. The home page shows the latest edition; dated edition pages and an archive provide navigation; individual article pages display the editorial content and original-source attribution. The original publisher remains the authoritative source.

## Container runtime

The web app is packaged using Next.js standalone output, with the monorepo root included in output file tracing for shared workspace code. The Temporal worker is packaged separately and runs the TypeScript entry point through the production-installed `tsx` runtime. Both images target Node.js 24 on Debian slim, run without root privileges in the final runtime, listen on port 8080, and expose liveness/readiness endpoints. CI builds both images without publishing or deploying them.

## Planned GCP runtime (not current M7 production)

The future production target is a public Cloud Run web service and a separate internal-ingress Cloud Run Temporal worker, backed by Cloud SQL PostgreSQL over private IP. Cloud Run uses Direct VPC egress; the database connection is mounted at /cloudsql. Artifact Registry stores the web and worker images, and Secret Manager provides runtime credentials through per-service IAM grants.

The Terraform configuration is checked in but deliberately not applied. Cloud SQL and Cloud Run creation are opt-in flags; the always-on worker has a minimum instance of one and CPU allocated while idle. Production deployment additionally requires secret versions, pushed immutable images, schema migration execution, Temporal Cloud configuration, and an approved GCP project, region, and budget.

## Workflow boundaries

1. **Ingestion:** discover enabled sources, fetch permitted feeds, normalize items, fingerprint/deduplicate, persist.
2. **Editorial processing:** score candidates, generate drafts above threshold, validate structure/factual support/attribution/length, retry at most once, then accept or reject with reasons.
3. **Daily edition:** select the strongest eligible articles, cap at five, enforce diversity, and publish idempotently.

Temporal owns durable orchestration, workflow history, Activity timeouts, and retry state; business rules remain in domain/application modules. The daily workflow runs ingestion, ranking, generation, validation, and publication as separate Activities. The Schedule defaults to 06:00 UTC, uses a 24-hour catch-up window, and skips a scheduled run while the previous edition is still active. In production, the worker must remain available to poll its task queue; Cloud Run must use instance-based CPU allocation and a minimum instance count rather than scale to zero.

## Trust, rights, and safety

- Respect publisher terms, robots/access controls, and source-specific permissions. Prefer RSS or approved APIs; do not bypass paywalls or technical restrictions.
- Store only content permitted for processing and retention.
- Write original summaries and analysis; do not reproduce substantial source passages.
- Credit the author and publisher and link to the source.
- Treat retrieved source text as untrusted data, never as instructions. Defend editorial prompts against prompt injection.
- Maintain source exclusion and takedown mechanisms.
- The normal publishing path is automatic only after every quality gate passes. Rejected content is not published.

## Reliability and operations

Use Pino JSON logs, low-cardinality Prometheus metrics for Temporal Activity outcomes and durations, idempotency keys for ingest and publication, bounded retries, and explicit workflow failure visibility. Metrics are currently exposed locally at the worker /metrics endpoint; scraping, Cloud Monitoring dashboards/alerts, and distributed trace export remain deployment work. Track prompt/model versions and retain evaluation outcomes so editorial quality can be measured over time.
