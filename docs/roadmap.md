# CoreSignal delivery roadmap

This document is the source of truth for CoreSignal's delivery milestones, current status, and implementation pull requests. The plan is organised around end-to-end capabilities rather than calendar-based sprints.

## Current status

<!-- prettier-ignore -->
| Milestone                                         | Scope                                                                             | Status      | Implementation                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0 — Engineering foundation                       | TypeScript monorepo, web and worker skeletons, PostgreSQL, shared domain, CI      | Complete    | [PR #1](https://github.com/Kasper77/coresignal/pull/1)                                                                                                                                                                                                                                           |
| M1 — RSS ingestion                                | RSS/Atom discovery, parsing, normalisation, deduplication, PostgreSQL persistence | Complete    | [PR #2](https://github.com/Kasper77/coresignal/pull/2)                                                                                                                                                                                                                                           |
| M2 — Article intelligence                         | Relevance scoring, ranking, candidate selection                                   | Complete    | [PR #4](https://github.com/Kasper77/coresignal/pull/4)                                                                                                                                                                                                                                           |
| M3 — Editorial generation                         | Structured engineering drafts with source-backed evidence and persistence         | Complete    | [PR #5](https://github.com/Kasper77/coresignal/pull/5)                                                                                                                                                                                                                                           |
| M4 — Editorial quality gates                      | Independent validation, retries, rejection reasons                                | Complete    | [PR #7](https://github.com/Kasper77/coresignal/pull/7)                                                                                                                                                                                                                                           |
| M5 — Daily editions and public reading experience | Edition selection, publication, public article pages                              | Complete    | [PR #8](https://github.com/Kasper77/coresignal/pull/8)                                                                                                                                                                                                                                           |
| M6 — Production readiness                         | Durable workflows, GCP deployment, observability and operations                   | Paused — deferred during M7 validation | [PR #10](https://github.com/Kasper77/coresignal/pull/10), [PR #11](https://github.com/Kasper77/coresignal/pull/11), [PR #12](https://github.com/Kasper77/coresignal/pull/12), [PR #13](https://github.com/Kasper77/coresignal/pull/13), [PR #14](https://github.com/Kasper77/coresignal/pull/14) |
| M7 — Low-cost product validation and public launch | Cost-capped daily pipeline, static validation deployment, editorial website redesign and reader validation | In progress — PRs open | [PR #17 — AI budget guard](https://github.com/Kasper77/coresignal/pull/17), [PR #19 — daily workflow](https://github.com/Kasper77/coresignal/pull/19), [PR #20 — static site](https://github.com/Kasper77/coresignal/pull/20); none merged or deployed |

**Current position:** M0–M5 are complete and merged into `main`. M6 implementation includes durable Temporal orchestration, production container packaging, a cost-gated GCP Terraform foundation, worker Activity metrics, and Terraform-defined Cloud Monitoring collection/dashboard/alerts. M6 is paused; no GCP infrastructure has been provisioned. M7.1's AI usage ledger is merged through [PR #17](https://github.com/Kasper77/coresignal/pull/17); the settlement-lock race fix is merged through [PR #23](https://github.com/Kasper77/coresignal/pull/23); and the daily GitHub Actions workflows are merged through [PR #24](https://github.com/Kasper77/coresignal/pull/24). The active M7.3 static-publication implementation is [PR #25](https://github.com/Kasper77/coresignal/pull/25), open on `main` with full CI green in [run #274](https://github.com/Kasper77/coresignal/actions/runs/43715971912). The M7.4 editorial redesign is [PR #21](https://github.com/Kasper77/coresignal/pull/21), open and stacked directly on PR #25. These are code changes, not live services. No Supabase project, hosted database, provider credentials/model-pricing variables, Cloudflare Pages project, custom domain or public deployment has been configured. The agreed M7 architecture remains GitHub Actions, Supabase Free PostgreSQL and an M7-only statically exported Next.js site on Cloudflare Pages, under a hard €50/month total-spend ceiling. Keep M6 Temporal/GCP code and Terraform in the repository, but do not provision or pay for that architecture during validation.

## Milestone details

### M0 — Engineering foundation

**Status:** Complete · [Implementation: PR #1](https://github.com/Kasper77/coresignal/pull/1)

Established the repository and runtime foundation:

- pnpm TypeScript monorepo with independently runnable web and worker applications.
- Next.js public-site skeleton and long-running Node.js worker.
- Shared domain package and initial PostgreSQL/Drizzle schema.
- Linting, formatting, typechecking, tests, and GitHub Actions CI.
- Architecture overview and initial architecture decision records.

GCP resources and production deployment are deliberately not part of this completed foundation milestone.

### M1 — RSS ingestion

**Status:** Complete · [Implementation: PR #2](https://github.com/Kasper77/coresignal/pull/2)

Implemented the first end-to-end product capability:

- Register and manage approved RSS/Atom sources through a CLI.
- Parse RSS 2.0 and Atom feeds and extract article metadata.
- Canonicalise article URLs and remove common tracking parameters.
- Apply request timeouts, response-size limits, redirect limits, and checks against local/private feed destinations.
- Persist article metadata in PostgreSQL with a unique canonical-URL constraint and conflict-safe inserts.
- Poll sources from the worker, with per-source failure isolation and liveness/readiness endpoints.
- Provide one-off ingestion and PostgreSQL-backed idempotency tests.

This slice stores feed metadata; it does not scrape full article pages or generate summaries.

### M2 — Article intelligence and ranking

**Status:** Complete · [Implementation: PR #4](https://github.com/Kasper77/coresignal/pull/4)

Implemented a deterministic, explainable baseline that turns ingested articles into ranked editorial candidates:

- Retain bounded publisher-provided RSS/Atom summaries for ranking; full article pages are not fetched.
- Infer the article category from its title and feed summary, using the source's configured categories as a fallback.
- Score relevance (30%), practical applicability (25%), novelty (20%), technical depth (15%), and industry impact (10%).
- Persist each dimension, weighted total, rationale, category, evaluation timestamp, and scoring version.
- Upsert evaluations by article and scoring version so a run does not create duplicate score rows.
- Select candidates deterministically, suppress duplicate fingerprints, apply source/category caps, and enforce a minimum score.
- Provide `pnpm rank:once` and the configurable `RANKING_MINIMUM_SCORE` threshold.
- Add parser/scoring/selection tests and a PostgreSQL-backed score-persistence test.
- Document a human-reviewable seed evaluation set and a calibration process in [ranking evaluation](ranking-evaluation.md).

**Acceptance criteria met:**

- Identical input and scoring configuration produce identical scores and ordering.
- Evaluations are traceable to the source article, rationale, and scoring version.
- Candidate selection is deterministic, explainable, and covered by tests.
- PostgreSQL integration tests verify score persistence, versioned upsert behaviour, and retrieval.

**Known limitations:** heuristic-v1 uses only titles and publisher-provided feed summaries. Novelty is a lexical proxy, not semantic novelty detection. The seed evaluation set is small and needs calibration with real feed examples before ranking becomes a hard editorial gate.

### M3 — Editorial generation

**Status:** Complete · [Implementation: PR #5](https://github.com/Kasper77/coresignal/pull/5)

Generate an original CoreSignal article from a ranked candidate and its permitted publisher-provided feed summary.

Implemented in this slice:

- Integrate the OpenAI Responses API using strict Structured Outputs and an application-owned editorial interface.
- Version prompts and record the model/prompt configuration used for each draft.
- Produce the agreed structure: headline, big idea, why it matters, key insights, practical takeaways, and original-source attribution.
- Require at least three insights and three practical takeaways.
- Require exact four-word evidence anchors for every insight and takeaway; anchors are checked against the source summary and are provenance metadata, not displayed quotations.
- Treat retrieved source text as untrusted data and explicitly reject unsupported evidence.
- Persist drafts in PostgreSQL with model, prompt version, and status.
- Make draft persistence idempotent per source article and prompt version.
- Provide `pnpm editorial:once` for a bounded local generation cycle.
- Cover generation, refusal/incomplete responses, evidence validation, orchestration, and PostgreSQL persistence with tests.

The generator targets 400–700 words, with an application limit of 1,000 words. It currently requires at least 100 words of publisher-provided feed summary before attempting generation.

### M4 — Independent editorial quality gates

**Status:** Complete · [Implementation: PR #7](https://github.com/Kasper77/coresignal/pull/7)

Prevent weak or unsafe generated content from reaching publication.

Implemented in this slice:

- Validate editorial structure, length, required sections, source attribution, duplicate sections, and exact evidence anchors deterministically.
- Run an independent structured model review of factual support and practical takeaway actionability using only the permitted publisher summary.
- Persist pass/fail evaluations and machine-readable rejection reasons in PostgreSQL.
- Permit at most one regeneration attempt per draft, with the retry count persisted transactionally.
- Keep drafts pending when the validation or generation service is unavailable; only passing drafts move to `validated`, and failed drafts move to `rejected`.
- Integrate validation into `pnpm editorial:once` and provide `pnpm validate:once` for drafts created before M4.

### M5 — Daily editions and public reading experience

**Status:** Complete · [Implementation: PR #8](https://github.com/Kasper77/coresignal/pull/8)

Turn validated editorial articles into the daily CoreSignal publication.

Implemented:

- Select only validated articles above the configured ranking threshold.
- Select at most five articles and prefer category and publisher diversity without lowering the quality threshold.
- Persist publication positions with a database uniqueness constraint and a per-edition advisory transaction lock.
- Make repeat publication for an existing date a no-op.
- Add the `pnpm publish:once` command, with an optional `EDITION_DATE` UTC override.
- Render the latest edition, dated editions, an archive, and individual article pages from PostgreSQL.
- Present original-source attribution and a direct publisher link; provenance anchors remain internal.
- Cover selection, publication idempotency, and PostgreSQL-backed public read queries with tests.

Operational boundary: publication is currently an explicit one-off command. Durable daily scheduling, deployment, and production operations are part of M6. Run `pnpm publish:once` against a configured local database to populate and inspect the site.

Search can start with PostgreSQL full-text search. Vector search is deferred until there is evidence that it materially improves discovery.

### M6 — Production readiness and operations

**Status:** Paused — intentionally deferred during M7 validation. Existing implementation is retained; no production infrastructure is provisioned. · [Implementation: PR #10](https://github.com/Kasper77/coresignal/pull/10), [PR #11](https://github.com/Kasper77/coresignal/pull/11), [PR #12](https://github.com/Kasper77/coresignal/pull/12), [PR #13](https://github.com/Kasper77/coresignal/pull/13)

Move from a working product slice to a dependable operated service.

Implemented in the first M6 slice · [Temporal orchestration: PR #10](https://github.com/Kasper77/coresignal/pull/10):

- Add a Temporal daily pipeline workflow with separate ingestion, ranking, editorial generation, validation, and publication Activities.
- Apply explicit Activity timeouts and bounded exponential retries while keeping business rules in the existing application services.
- Add a long-running Temporal worker with database/Temporal startup checks, liveness/readiness endpoints, and graceful shutdown.
- Add a workflow-start command and a Temporal Schedule command (default 06:00 UTC, 24-hour catch-up window, SKIP overlap policy).
- Document Temporal runtime configuration and operator procedures.

Implemented in the second M6 slice · [Container packaging: PR #11](https://github.com/Kasper77/coresignal/pull/11):

- Add a production Next.js standalone web image and a separate non-root Temporal worker image.
- Include web liveness/readiness endpoints; readiness verifies PostgreSQL connectivity.
- Keep runtime credentials outside image layers and environment files out of Docker build contexts.
- Add CI container builds for both images; they are built but not pushed to a registry.

Implemented in the third M6 slice · [GCP Terraform foundation: PR #12](https://github.com/Kasper77/coresignal/pull/12):

- Define the GCP APIs, dedicated VPC, Cloud Run subnet, Private Services Access, and Artifact Registry repository.
- Add separate runtime service accounts, read-only web/read-write worker database credentials, and per-secret access to Secret Manager and Cloud SQL.
- Define an optional private-IP PostgreSQL instance with automated backups and point-in-time recovery.
- Define optional Cloud Run web and Temporal worker services; the worker stays warm with CPU allocated while idle for durable Temporal polling.
- Gate Cloud SQL and Cloud Run resource creation behind explicit variables that default to false; secret values remain outside Terraform state.
- Add a pinned Google provider lockfile and CI formatting/provider-schema validation without GCP credentials or resource provisioning.

Implemented in the fourth M6 slice · [Worker observability: PR #13](https://github.com/Kasper77/coresignal/pull/13):

- Expose an internal Prometheus metrics endpoint from the Temporal worker.
- Instrument ingestion, ranking, editorial generation, validation, and publication Activity attempts with success/failure counters and duration histograms.
- Keep metric labels bounded to fixed Activity names and outcomes; never attach source/article IDs.
- Add tests and operator documentation for metric semantics, process-local reset behaviour, and the monitoring boundary.

Implemented in the fifth M6 slice · [Cloud Monitoring collection: PR #14](https://github.com/Kasper77/coresignal/pull/14):

- Add Google's Managed Service for Prometheus sidecar to the Cloud Run Temporal worker. It scrapes the existing internal `/metrics` endpoint on port 8080 using the default 30-second interval.
- Enable the Cloud Monitoring and Cloud Logging APIs and grant the worker service account the required metric-writer and log-writer roles.
- Define a Cloud Monitoring dashboard for worker readiness, Activity attempt rates, and p99 Activity duration.
- Define alert policies for worker-not-ready/missing telemetry and sustained Activity failures.
- Allow existing Cloud Monitoring notification channels to be connected through a Terraform input; routing and ownership still require explicit configuration.
- Keep the service internal-only and the monitoring resources conditional on the existing Cloud Run deployment flag. CI validates the Terraform configuration but does not provision or verify live GCP resources.

Remaining M6 scope:

- Provision GCP infrastructure using Terraform.
- Deploy the web and Temporal worker to Cloud Run and PostgreSQL to Cloud SQL.
- Configure service identities, secrets, networking, backups, and environment separation.
- Ensure worker capacity and billing settings support the chosen workflow execution model.
- Add distributed trace propagation across Temporal Workflow/Activity boundaries and decide whether trace export is needed for the initial production workload.
- Configure notification channels and alert ownership; tune thresholds against live worker behaviour, then add SLO-based alerting and any required structured log queries.
- Add deployment automation, rollback procedures, and cost controls.

Production infrastructure should be provisioned only after the GCP project, region, and budget are agreed.


### M7 — Low-cost product validation and public launch

**Status:** In progress — M7.1, M7.2 and AI-settlement hardening are merged; M7.3 is under review in PR #25 and M7.4 is under review in PR #21. No validation infrastructure is provisioned.  
**Decision record date:** 15 November 2026.  
**Purpose:** Put CoreSignal in front of real readers, validate the publication's editorial value and reader demand, and avoid spending on production-scale infrastructure before there is evidence that the product warrants it.

M7 has two equally important outcomes:

1. A dependable, automated daily publication workflow that costs no more than the agreed budget.
2. A visually distinctive, high-quality engineering publication that readers will enjoy returning to.

A working pipeline or a reachable placeholder website is not sufficient to call M7 complete.

#### Strategy decision log — rationale and consequences

The following records are the agreed product and engineering decisions. In a future ChatGPT conversation, use these as existing context; do not ask the owner to repeat or re-decide them. Change a decision only when new evidence meets its revisit condition or the owner explicitly approves a change.

<!-- prettier-ignore -->
| ID | Decision | Why we made it | Consequence / trade-off | Revisit when |
| --- | --- | --- | --- | --- |
| D-01 | Hard ceiling of €50 total spend per calendar month during validation. | The immediate question is whether people value CoreSignal, not whether we can operate a production-scale platform. Infrastructure spend should not outrun product evidence. | Every provider, API and domain cost must fit within this ceiling, including taxes and FX effects. Prefer spending materially below the ceiling. | Reader demand, reliability needs or product economics justify a new budget and the owner approves it. |
| D-02 | Target at most €35/month for AI API usage and reserve at least €15 for domain, taxes/FX effects and contingency. Add an application-level usage ledger and hard stop. | AI is the principal variable cost; the spend needs to be bounded before generation requests are made, not merely noticed on a billing dashboard afterwards. | When the AI allowance is exhausted, stop new model calls. Ingestion and ranking may continue, but no unvalidated content can be published. Billing alerts are supplementary, not the primary control. | Actual usage data supports a different allocation while preserving the €50 total ceiling, or the owner explicitly changes the ceiling. |
| D-03 | Use GitHub Actions scheduled and manually triggered workflows instead of an always-on worker during M7. | The daily pipeline is a batch workload. Paying for an always-on process and durable orchestration before there is product demand is unnecessary. | Scheduling is best-effort, not an exact-time SLA. Include manual reruns, concurrency control, idempotency, failure reporting and a last-known-good publication. | The publication needs stronger scheduling guarantees, more complex orchestration or runtime characteristics that justify a paid worker. |
| D-04 | Use Supabase Free PostgreSQL during M7 and preserve the existing PostgreSQL schema/repositories. | The product already uses PostgreSQL and existing persistence logic. A managed free tier avoids paying for Cloud SQL while minimising database migration work. | Respect free-tier capacity, pause and backup limitations. Implement encrypted exports and test restoration. Do not assume production-grade backups or point-in-time recovery. | Capacity, availability, backup or operational needs exceed the free tier, or provider terms change materially. |
| D-05 | Serve the M7 public website as a Next.js static export on Cloudflare Pages Free. | The publication changes once per day. Building the public pages after publication means readers do not need request-time compute or database queries. Static hosting is simpler and cheaper for validation. | The M7 web build reads published data at build time and emits static HTML/assets for the homepage, article pages and editions. The website reflects the last successful build, not arbitrary live database changes. A failed build must not replace the last good deployment. | Reader-facing functionality requires request-time data, personalisation, interactive server features, fresher content or other dynamic capabilities. |
| D-06 | Static export is temporary for M7; preserve the option to return to dynamic Next.js rendering for the M6 Cloud Run architecture. | Static rendering is chosen for its validation economics, not because static-only rendering is a permanent product or architecture requirement. We may need request-time database reads and dynamic behaviour once we invest in production hosting. | Keep domain logic, publication services, repositories and editorial rules independent of the rendering mode. Isolate static build-time data loading from shared business logic. Do not permanently remove the existing standalone/server deployment path or hard-code build-only assumptions into shared packages. | When M7 validation succeeds, or earlier if a concrete dynamic requirement emerges, reassess rendering mode as part of the M6 deployment decision. |
| D-07 | Keep the existing M6 Temporal, worker, container and GCP Terraform implementation in the repository; do not provision it during M7. | It represents the future production path and prior engineering investment. The cost decision is to defer deployment, not throw away the architecture or undo completed work. | No paid GCP infrastructure, Cloud SQL, Cloud Run, GCP load balancer, Cloud Monitoring/Managed Prometheus or Temporal Cloud during validation. Keep documentation honest that code/configuration is not the same as deployed infrastructure. | Reader evidence, growth, availability needs or a new approved budget justify production deployment. |
| D-08 | Preserve the existing editorial pipeline and quality rules: maximum five selected articles per edition, ranking threshold, independent validation and no more than one regeneration retry per draft. | CoreSignal's differentiation is selection and source-grounded editorial quality, not volume. Cost-saving must not weaken the trust boundary or publish unsupported material. | Keep generation bounded by token/output limits. Never publish pending, rejected or unvalidated content. If the AI cap is reached, publish no new AI-generated articles rather than bypassing validation. | Measured editorial results justify a change to selection/quality policy and the owner approves it. |
| D-09 | Treat the website's visual quality as a launch requirement. The experience must feel like a premium technical publication, not a SaaS dashboard or generic AI blog. | CoreSignal is a reader-facing publication. Trust, clarity, distinctiveness and the desire to return are part of the product value; a merely functional list of generated cards undermines that proposition. | Invest in typography, layout, editorial hierarchy, responsive behaviour and useful technical visuals before public launch. Avoid random stock imagery, generic AI visuals, excessive gradients and repetitive dashboard cards. | Design changes should be driven by reader feedback, accessibility findings or measured usability issues, not arbitrary decoration. |
| D-10 | Validate for an initial two-to-three-month period before deciding whether to fund production-scale infrastructure. | We need evidence from actual usage before committing to recurring operational cost. | Measure returning readers, edition/article engagement, topic interest, reader feedback, publication reliability, editorial quality and real cost. Do not optimise only for article volume or deploy more infrastructure simply because it is ready. | At the end of the validation period, or sooner if clear evidence changes the economics or reliability needs. |

#### M7 implementation update — 15 November 2026

The first two M7 delivery slices and the AI settlement hardening are merged into `main`; the static website and editorial experience remain open for review:

- **M7.1 — AI usage ledger and spending guard:** [PR #17](https://github.com/Kasper77/coresignal/pull/17), merged. Adds a PostgreSQL AI usage ledger, serialised monthly cost reservations, model-specific EUR pricing configuration, metered Responses API calls for editorial generation/validation one-shot CLIs, failure-closed behaviour when pricing is missing, and unit/PostgreSQL integration tests. The application allocation is capped at €35/month. This is not a provider-enforced billing cap and does not guarantee the all-in €50 product bill.
- **M7.1 hardening — settlement/reservation concurrency:** [PR #23](https://github.com/Kasper77/coresignal/pull/23), merged. Serialises actual-cost settlement under the same monthly PostgreSQL advisory lock used by new reservations. It records provider-reported overrun rather than hiding it, then blocks subsequent reservations when the ledger has exhausted or exceeded the configured allocation. A response may still cost more than its reservation; review provider billing as a second control.
- **M7.2 — Daily GitHub Actions workflow:** [PR #24](https://github.com/Kasper77/coresignal/pull/24), merged. Adds the scheduled/manual batch workflow and separately confirmed migration workflow. Scheduled execution remains disabled unless `CORESIGNAL_M7_ENABLED=true`; manual editorial execution defaults to false and requires explicit opt-in. It calls existing one-shot commands and does not invoke Temporal. No provider secrets or database connection have been configured, and no real editorial run has been executed.
- **M7.3 — Static publication target:** [PR #25](https://github.com/Kasper77/coresignal/pull/25), open on `main`. Adds a separate `apps/web-static` Next.js application using `output: 'export'`, reuses the public page components and PostgreSQL publication queries, generates published article and edition routes at build time, and emits the archive, RSS, `sitemap.xml` and `robots.txt`. It fixes ISO edition-date parsing with regression tests, adds a prebuild guard against empty output, a CI fixture plus static-output checks, and a gated Cloudflare Pages build/deploy workflow. Deployment-write permission is scoped to the deploy job and production deploys are serialised. The dynamic `apps/web` application remains intact for the future M6 Cloud Run path. Full CI passed in run #274, including container builds and Terraform validation. No provider project or credentials are configured.
- **M7.4 — Editorial publication redesign:** [PR #21](https://github.com/Kasper77/coresignal/pull/21), open and stacked directly on PR #25. Replaces the generic dark-card presentation with a paper-and-ink editorial system, serif display headlines, responsive masthead/footer, lead-story homepage and edition index, structured article reading layout, grouped archive, About/editorial-policy page and article/edition SEO metadata. Dynamic and static builds share the same page components. Adds a post-build smoke check for the homepage, archive, About page, matching article/edition content, RSS, robots, sitemap and accidental database-URL exposure. Adds the M7.5 launch-readiness runbook. The prior M7.4 implementation passed CI in run #268, including the dedicated production-mode smoke check; a fresh full run on the latest clean PR #25 rebase is still required. Real-content desktop/mobile visual QA remains outstanding.

**Current verification boundary:** PRs #17, #23 and #24 are merged into `main`. PR #25 passed full repository CI in run #274: lint, TypeScript, tests, PostgreSQL-backed static article/edition route generation, static/dynamic web builds, formatting, container builds and Terraform validation. PR #21 is open on top of PR #25; its earlier implementation passed full CI in run #268, including the production-mode static-output smoke check, but the latest clean rebase has not yet received a fresh full run. Passing CI proves repository code, not hosted deployment. The daily pipeline has not run against Supabase; the static site has not been built from hosted data or deployed to Cloudflare Pages. Real-content desktop/mobile visual QA, Supabase provisioning, Cloudflare setup, domain configuration, analytics and execution of the documented backup/restore procedure remain future work.

#### M7 target architecture

<!-- prettier-ignore -->
| Concern | Validation choice | Rationale / constraint |
| --- | --- | --- |
| Daily orchestration | GitHub Actions schedule plus manual workflow dispatch | Batch workload; no always-on compute. |
| Persistent database | Supabase Free PostgreSQL | Reuse current schema, migrations and PostgreSQL repositories. |
| Public website | Next.js static export hosted on Cloudflare Pages Free | Static reader requests; no request-time web server/database cost. This is an M7 deployment mode only. |
| AI | OpenAI API, model selection based on current pricing and measured quality | Meter every call; enforce the monthly budget guard; bound outputs and retries. |
| Secrets | GitHub Actions repository/environment secrets | No secrets in source control, images, static output or logs. |
| Domain/DNS | Custom domain on Cloudflare Pages using the lowest-cost suitable registrar/DNS setup | Avoid the GCP load balancer and Cloud DNS during validation. |
| Monitoring | Workflow outcome/failure notification, AI usage ledger, basic cost review and lightweight site analytics | Defer GCP dashboards, Prometheus and distributed tracing. |

#### Target daily pipeline

1. Run once per day using GitHub Actions. Include manual dispatch for recovery. Choose a schedule away from the top of the hour and do not promise an exact publication minute.
2. Apply database schema migrations through a controlled, reviewed release step, rather than as an uncontrolled side effect of every daily run.
3. Execute the existing one-shot pipeline stages in order: ingestion, ranking, editorial generation, independent validation and publication.
4. Fail closed. Pending, rejected, unsupported or unvalidated material must never become public.
5. After publication, build the static Next.js site from the published database state. Generate homepage, published article routes, dated editions, archive, metadata, sitemap and RSS.
6. Deploy only after the build and checks succeed. A failed pipeline or build must not replace the last known-good public edition/site.
7. Use concurrency controls and existing idempotency protections so manual reruns cannot race a scheduled run or create duplicate publications.
8. Report failure clearly and document manual recovery. GitHub Actions schedules are best-effort and can be delayed or missed; the product must tolerate this.

GitHub Actions schedules run from the default branch and can be delayed or dropped during high load. Keep the manual dispatch path available and monitor the latest successful edition. Public-repository scheduled workflows may also be disabled after prolonged repository inactivity; verify current GitHub behaviour when implementing.

#### Critical Next.js rendering decision: static for M7, dynamic remains the future option

The existing `apps/web` Next.js application remains dynamic: its public pages use request-time rendering, query PostgreSQL while serving requests, and retain the standalone output used by the future M6 server deployment. PR #20 adds a separate M7 static-export application rather than changing that runtime.

The M7 static-export target is implemented in `apps/web-static` in PR #20 (open and unmerged):

- Use Next.js `output: 'export'` with a separate static build configuration.
- Reuse the existing homepage, article, archive and edition page components, plus the shared publication query functions. The static route wrappers use `generateStaticParams` to generate published article IDs and edition dates from PostgreSQL at build time.
- Emit static HTML/assets for the homepage, archive, published articles and dated editions, plus `sitemap.xml`, `robots.txt` and an RSS 2.0 feed.
- Keep database access in the build process. Reader requests are served from static files and do not require a running Next.js server or live database connection.
- Exercise article and edition route generation in CI using a temporary fixture inserted only into the disposable CI PostgreSQL database. The production build guard refuses to generate a deployable site without at least one published article.
- The separate Cloudflare Pages workflow builds and uploads an artifact after a successful daily publication on `main`; actual deployment remains disabled until explicitly enabled or manually confirmed and the required provider settings exist.

The static export has passed repository CI, including the generated article and edition routes and the existing dynamic web build/container. It has not yet been built against a hosted Supabase database or deployed to Cloudflare Pages.

**Do not treat this as a permanent static-only migration.** The future M6 production deployment may use dynamic Next.js rendering on Cloud Run, with request-time database access, if the product requires it. To preserve that path:

- Keep editorial rules, publication selection, schema, repositories and domain/business logic independent of Next.js rendering details.
- Keep the M7 build-time data-loading adapter separate from shared business logic and worker services.
- Avoid embedding static-build assumptions into shared domain or persistence packages.
- Preserve the existing standalone/server deployment configuration or make its restoration a small, documented change. Do not delete useful server-side routes or runtime capabilities merely to satisfy M7.
- When moving back to the M6 deployment, reassess the rendering strategy. Restore/use the dynamic server build and runtime database connection if request-time data, interactive server behaviour or fresher content is required.
- Document export-specific limitations and add checks that make the future dynamic path straightforward to restore.

**Summary of the decision:** M7 uses build-time data access and static hosting to minimise recurring costs. The underlying product/data architecture remains compatible with dynamic Next.js rendering when we later choose to provision and pay for the M6 server architecture. Static export is an M7 deployment optimisation, not a permanent architectural decision.

#### Database, security and backup constraints

- Use Supabase as a managed PostgreSQL host, not as a replacement for the current domain/repository layer. Preserve schema and migration history.
- Store database and OpenAI credentials in GitHub Actions secrets. Use SSL and a connection method suitable for CI/build-time access.
- Verify current Supabase Free database, storage and egress limits, pause policy and backup entitlements before launch. Do not treat a daily workflow access as a guarantee against project pausing.
- Free-tier database hosting does not remove the need for backups. Implement encrypted database exports and a tested restoration procedure before public launch; repeat exports regularly.
- Do not assume the free tier provides point-in-time recovery or production-grade automated backups.
- Disable automatic upgrades, paid add-ons and usage-based extras unless explicitly approved.

#### Website strategy and visual identity

**Positioning:** CoreSignal is an independent, curated engineering publication: “Engineering signal. Zero noise.” It should feel like a premium technical magazine for people who design, build and operate software — not an admin console, SaaS dashboard, generic AI blog or collection of autogenerated cards.

**Visual quality is part of launch acceptance.** The direction should combine editorial polish, technical credibility and a recognisable identity:

- Use confident editorial/display typography for the brand and headlines, a highly readable sans-serif for body copy, and restrained monospace details for technical metadata.
- Establish a disciplined system: deep ink/charcoal tones, calm neutral reading surfaces, strong text contrast and a restrained signal-blue accent. The current dark direction may inform the identity, but long-form readability takes priority over making every surface a dark card.
- Use generous whitespace, a clear grid, deliberate alignment, strong headline hierarchy and consistent spacing.
- Use technical visuals only when they add meaning: diagrams, timelines, subtle grid motifs, linework or data visualisations. Visuals should explain or reinforce the content, not decorate empty space.
- Avoid random stock photography, generic AI imagery, excessive gradients, glassmorphism, glowing borders, noisy backgrounds and repetitive dashboard-style cards.
- Make the experience responsive and accessible: readable line lengths, adequate contrast, semantic headings, visible focus states, keyboard navigation, meaningful link labels and touch-friendly controls.
- Maintain one coherent visual identity across homepage, article pages, archive, About/editorial policy, RSS and social previews.

**Homepage structure:**

1. Restrained masthead with CoreSignal wordmark and clear navigation: Latest, Topics, Archive, About and RSS.
2. Distinctive editorial hero with the positioning line and a compelling explanation of the publication's value.
3. Prominent lead story for the edition, with category, strong headline, editorial summary, reading time and a clear reading action.
4. “Today's edition” section for the remaining stories, using a considered editorial list or varied layout. Never pad an edition with filler.
5. Lightweight Topics area based on real available categories.
6. Brief editorial-method/quality statement that builds trust without dominating the page.
7. Thoughtful footer with About, editorial policy, archive and RSS links.

**Article page structure:**

1. Breadcrumb/navigation, category, edition date and reading time.
2. Strong headline and concise standfirst.
3. Distinctive “The big idea” section.
4. “Why it matters” with practical context.
5. “Key insights” with clear typographic hierarchy.
6. “Practical takeaways” presented as useful actions, not decorative cards.
7. Original-source attribution, publisher and direct source link.
8. Related CoreSignal articles where relevant.
9. Optional desktop table of contents where it improves navigation; collapse naturally on mobile.

**Archive and supporting pages:**

- Group archive entries by month/year and make edition dates and article counts easy to scan.
- Keep dated editions visually consistent with homepage and article pages.
- Add an About / Editorial Policy page explaining source selection, ranking, AI usage, validation and how to report a correction. Be transparent about automation and editorial oversight.
- Publish an RSS feed.
- Defer accounts, comments, newsletter infrastructure, paywalls, personalisation and advanced/vector search until reader demand justifies them.

**Design process:** create desktop and mobile wireframes plus reusable design tokens/components first. Build previews using actual generated content, inspect the homepage and article page, then apply the system to archive and supporting pages. Review common mobile and desktop widths before launch.

#### SEO, accessibility and reader measurement

- Set meaningful titles, descriptions, canonical URLs and Open Graph/social metadata for homepage, every article and every edition.
- Generate sitemap.xml, robots.txt and RSS/Atom from published data.
- Use semantic HTML, accessible contrast, keyboard/focus support and a sensible heading hierarchy.
- Optimise static assets and fonts; avoid unnecessary client-side JavaScript.
- Add lightweight, privacy-conscious analytics to understand visits, article views and returning readership. Do not add a paid analytics service or invasive tracking by default.
- Track edition visits, article click-through, returning readers, topic interest, source diversity, editorial rejection rate, publication success and reader feedback. Do not optimise for article volume alone.

#### M7 budget guardrails

<!-- prettier-ignore -->
| Cost area | Target monthly spend |
| --- | ---: |
| Cloudflare Pages | €0 within the Free plan |
| Supabase PostgreSQL | €0 within the Free plan |
| GitHub Actions | €0 within the included allowance |
| GCP and Temporal Cloud | €0 — do not provision M7 infrastructure |
| OpenAI API | Target cap of €35 |
| Domain, FX/tax effects and contingency | Reserve at least €15 |
| **Total** | **Hard ceiling: €50/month** |

These are planning targets, not a guarantee that provider terms will never change. Before launch, verify current provider terms, account-specific allowances, GitHub Actions minutes, database/storage/egress limits, Cloudflare Pages build/custom-domain limits, domain renewal costs, current OpenAI pricing and tax treatment. Confirm no paid plans, usage-based overages or automatic upgrades are enabled without approval. Review actual costs monthly.

#### M7 implementation sequence and estimate

Estimated effort is **five to seven engineering working days**, typically around one to two calendar weeks depending on account setup, domain access, implementation findings and review. This is an estimate, not a committed launch date.

<!-- prettier-ignore -->
| Slice | Scope | Exit condition |
| --- | --- | --- |
| M7.1 — Validation foundation | Provision Supabase Free, apply migrations, implement the AI usage ledger and hard cap | AI usage ledger in PR #17 and settlement concurrency fix in PR #23 are merged; hosted PostgreSQL and pricing/secrets still need owner-approved setup and validation |
| M7.2 — Automated daily pipeline | GitHub Actions schedule/manual dispatch, sequential one-shot commands, concurrency, idempotency and failure reporting | Workflow code is merged through PR #24; scheduled and manual gates remain disabled until provider configuration and a reviewed first live run |
| M7.3 — Static validation website | Separate static-export app, generated article/edition routes, SEO/RSS artifacts and gated Cloudflare Pages workflow | Clean implementation is open in PR #25 with full CI green; merge, hosted database, provider setup and successful static preview deployment remain pending |
| M7.4 — Publication design | Premium technical-publication redesign for homepage, articles, archive, About/editorial policy and RSS; responsive design system | Editorial implementation is open in PR #21 stacked on PR #25; refresh full CI on this clean base and review real published content at mobile and desktop widths |
| M7.5 — Launch readiness | SEO/accessibility review, analytics, source attribution, backup/restore, budget and failure-path tests | The operator runbook is documented in [docs/operations-m7-launch-readiness.md](operations-m7-launch-readiness.md); hosted setup, real daily run, encrypted backup/restore test, rollback and public acceptance checks remain unexecuted |

The visual design work may proceed alongside the pipeline and hosting work, but final visual QA must use actual generated content and the deployed static output.

#### M7 public-launch acceptance criteria

M7 is complete only when:

- A scheduled and manually triggered GitHub Actions run completes ingestion, ranking, generation, validation and publication.
- Failed generation or validation never publishes unvalidated content.
- Each edition contains no more than five qualifying articles and is never padded with filler.
- The workflow is idempotent and safe under retries/manual reruns.
- The M7 Next.js build emits static HTML for the homepage, every published article, every available edition, archive and 404 page.
- A successful publication triggers a successful static build and Pages deployment; failed builds preserve the last known-good public site.
- The public site has the agreed premium technical-publication look and is compelling, readable and responsive on desktop and mobile.
- Each article explains the big idea, why it matters, key insights and practical takeaways, and clearly attributes/links the original source.
- About/editorial policy, RSS, sitemap, robots and metadata are present.
- Accessibility basics, links, navigation, canonical URLs and social previews are checked.
- A database export exists and a restoration test has succeeded.
- The application-level AI monthly cap has been tested and blocks further model calls when reached.
- Actual usage and costs have been inspected; the plan stays within €50/month and no unintended paid GCP/Temporal resources exist.
- Runbooks cover missed schedules, pipeline failure, static build/deploy failure, paused Supabase project and restoring the previous site deployment.
- The future dynamic Next.js/Cloud Run path remains documented and has not been accidentally removed by the M7 static-export changes.

#### Explicitly deferred during M7

Do not spend time or money on these unless a concrete blocker makes one essential:

- GCP Cloud SQL, Cloud Run, networking, external Application Load Balancer, Cloud DNS, production Cloud Monitoring/Managed Prometheus.
- Temporal Cloud and the always-on Temporal worker.
- Distributed tracing, SLO infrastructure, high availability, multi-region deployment, point-in-time recovery and paid database backups.
- User accounts, comments, newsletter subscriptions, paywalls, personalisation, advanced semantic/vector search and speculative features.

Keep M6 code and Terraform. M7 is a low-cost validation deployment path, not deletion or rejection of the future production architecture. Revisit M6 when reader evidence, growth or reliability needs justify it and the budget is explicitly reconsidered.

#### Validation period and decision gate

After public launch, operate M7 for an initial **two-to-three-month validation period**. Review reader engagement, return visits, article quality, topic interest, reader feedback, publication reliability and actual operating costs. Decide whether to continue the lean setup, improve the publication, or fund M6 production deployment. Do not upgrade infrastructure simply because the engineering work is available.

#### New-chat handoff — authoritative starting context

When continuing CoreSignal in a new ChatGPT conversation:

1. Start from the repository at https://github.com/Kasper77/coresignal and read this file, especially Current status, the M6 section and this M7 section.
2. Treat M7 as the approved next milestone. The €50/month ceiling, low-cost architecture, editorial rules, visual direction and temporary nature of static export are agreed decisions. Do not ask the owner to repeat them.
3. Read the strategy decision log, including each decision's rationale, trade-off and revisit condition. If proposing a different implementation, explain which recorded decision it changes and why.
4. Inspect the current default branch, pull requests, CI status, roadmap and relevant code before claiming implementation status. This file records strategy; GitHub state is the source of truth for code and CI, and live provider consoles are the source of truth for deployment.
5. Be precise about what is proposed, implemented, merged, deployed and verified. Passing CI is not proof that a hosted pipeline or public website is live.
6. Continue from the existing M7 PRs rather than recreating them. PR #17 (AI usage ledger), PR #23 (settlement serialisation) and PR #24 (daily workflow) are merged. Review and merge PR #25 (static publication) first, then PR #21 (editorial redesign) after its parent is merged. Update this roadmap with every material status change.
7. Do not provision paid GCP/Temporal infrastructure or increase the €50/month ceiling without explicit owner approval.

**Immediate next engineering action:** complete a fresh full CI run for PR #21 on its clean PR #25 base, then review and merge PR #25 before PR #21. Keep scheduled execution and Cloudflare deployment disabled until the hosted database, model pricing, credentials and Pages project are configured and reviewed. Complete real-content visual QA for M7.4, then follow the M7.5 launch-readiness runbook. Do not provision the deferred GCP/Temporal architecture during validation.

#### Provider documentation to re-check before implementation

Provider plan limits and product behaviour change. Re-check the current terms and account settings before provisioning:

- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Supabase pricing: https://supabase.com/pricing
- Supabase Free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Supabase database backups: https://supabase.com/docs/guides/platform/backups
- GitHub Actions pricing: https://github.com/pricing
- GitHub Actions workflow events and schedule behaviour: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- Next.js static exports: https://nextjs.org/docs/app/guides/static-exports
- Next.js generateStaticParams: https://nextjs.org/docs/app/api-reference/functions/generate-static-params

## Delivery conventions

CoreSignal is developed using trunk-based development:

1. Agree on one small vertical slice and its acceptance criteria.
2. Create a short-lived feature branch from the latest `main`.
3. Implement the functionality and relevant tests together.
4. Open a focused pull request; CI must pass before merge.
5. Squash merge into `main`, then delete the feature branch.
6. Update this roadmap in the same PR when milestone status or scope changes.

Keep changes small and independently releasable. Avoid long-lived feature branches, speculative abstractions, and unrelated refactoring in a vertical-slice PR.
