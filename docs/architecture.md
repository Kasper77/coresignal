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

## Current production system shape (M7)

The production editorial run is a manually dispatched GitHub Actions workflow. The GitHub-hosted runner executes the pipeline stages in sequence: source registration, feed ingestion, ranking, editorial generation, independent validation, review export, publication, static-site build, and Cloudflare Pages deployment. The workflow does not depend on a continuously running application worker or Temporal service.

- **Orchestration and execution:** GitHub Actions runs the one-shot daily pipeline. Scheduled execution remains disabled pending explicit approval.
- **Database:** Supabase-hosted PostgreSQL is the source of truth; Drizzle manages schema and migrations.
- **Public website:** The Next.js static-site application is built from published database content in the workflow and deployed to Cloudflare Pages.
- **AI:** OpenAI API is used behind an application-owned editorial interface. Generated output is independently validated before publication.
- **Shared code:** Domain, database, ingestion, ranking, and editorial packages are modules in the monorepo, not separately deployed services.

## Deferred target system shape (M6)

Temporal-based durable orchestration and the GCP runtime are future architecture, not the current M7 production path. The repository contains the worker, Temporal Workflows and Activities, start/schedule commands, Dockerfiles, and Terraform definitions, but these components are not deployed as production infrastructure.

- **Workflow orchestration:** Temporal Workflows and Activities, with Temporal Schedules for daily editions; Temporal Cloud is the intended managed service.
- **Runtime:** Separate Google Cloud Run web and worker services, with Cloud SQL for PostgreSQL.
- **Infrastructure:** Terraform definitions and Artifact Registry images; production provisioning and deployment remain deferred and require an approved project, region, and budget.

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

## Container images (CI only)

The repository defines a Next.js standalone web image and a separate Temporal worker image. CI builds both images to validate their Dockerfiles and application packaging. These images are not currently published to Artifact Registry or deployed to production. The public M7 website is delivered as a static export through Cloudflare Pages.

## Planned GCP runtime (not current M7 production)

The future production target is a public Cloud Run web service and a separate internal-ingress Cloud Run Temporal worker, backed by Cloud SQL PostgreSQL over private IP. Cloud Run uses Direct VPC egress; the database connection is mounted at /cloudsql. Artifact Registry stores the web and worker images, and Secret Manager provides runtime credentials through per-service IAM grants.

The Terraform configuration is checked in but deliberately not applied. Cloud SQL and Cloud Run creation are opt-in flags; the always-on worker has a minimum instance of one and CPU allocated while idle. Production deployment additionally requires secret versions, pushed immutable images, schema migration execution, Temporal Cloud configuration, and an approved GCP project, region, and budget.

## Workflow boundaries

The current M7 GitHub Actions workflow runs these stages in sequence:

1. **Ingestion:** register enabled sources, fetch permitted feeds, normalize items, fingerprint/deduplicate, and persist.
2. **Ranking and editorial processing:** score candidates, generate drafts above threshold, independently validate structure/factual support/attribution/length, and apply the bounded regeneration limit.
3. **Publication and delivery:** export the editorial review, select only validated articles (maximum five), publish the UTC edition idempotently, build the static site, and deploy it to Cloudflare Pages.

The Temporal implementation is a deferred M6 orchestration option. If adopted, Temporal will own durable workflow history, Activity timeouts, and retry state while business rules remain in domain/application modules. Its planned Schedule defaults to 06:00 UTC, uses a 24-hour catch-up window, and skips overlapping editions. Those Temporal scheduling and Cloud Run worker availability settings do not describe the current M7 production runtime.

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
