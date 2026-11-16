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
| M7 — Low-cost product validation and public launch | Cost-capped daily pipeline, static validation deployment, editorial website redesign and reader validation | In progress — one validated editorial draft exported; public-launch gates remain | [PR #17 — AI budget guard](https://github.com/Kasper77/coresignal/pull/17), [PR #23 — settlement race fix](https://github.com/Kasper77/coresignal/pull/23), [PR #24 — daily workflow](https://github.com/Kasper77/coresignal/pull/24), [PR #25 — static export](https://github.com/Kasper77/coresignal/pull/25), [PR #26 — editorial redesign](https://github.com/Kasper77/coresignal/pull/26), [PR #29 — source feed validator](https://github.com/Kasper77/coresignal/pull/29), [PR #43 — editorial preview export](https://github.com/Kasper77/coresignal/pull/43), [PR #44 — artifact path fix](https://github.com/Kasper77/coresignal/pull/44), [PR #45 — launch-readiness state](https://github.com/Kasper77/coresignal/pull/45) |

**Current position (15 November 2026):** M0–M5 are complete. M6 remains paused; no GCP/Temporal production infrastructure has been provisioned. M7 has a provisioned Supabase Free project in France with six migrations applied, seven verified RSS feeds registered, 74 article records ingested, and 12 ranked candidates. One Netflix TimeSeries article has a saved draft that passed independent validation; the read-only Markdown preview export was successfully generated, downloaded and reviewed (workflow run [#43755598938](https://github.com/Kasper77/coresignal/actions/runs/43755598938)). PR #45 reconciled the launch-readiness runbook with the verified environment state and merged as `cabe7f2ba37fb54cd85d85e9b9a9cf189ccc64bc`; all post-merge CI jobs passed in run [#43757794028](https://github.com/Kasper77/coresignal/actions/runs/43757794028). A Cloudflare Pages project named `coresignal` exists but has not received a deployment; no custom domain is attached. The owner previously confirmed the required repository secrets and variables were configured, but secret values, provider-side spend controls, current model pricing and billing limits have not been independently verified. Supabase Free has no automatic database backups or point-in-time recovery; a manual encrypted export and successful restore test remain outstanding ([Supabase backup documentation](https://supabase.com/docs/guides/platform/backups), [plan comparison](https://supabase.com/pricing)). `CORESIGNAL_M7_ENABLED=false` and `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=false` remain the required safe settings. No draft has been published, no public deployment has occurred, and no recurring pipeline is authorised. M6 GCP/Temporal remains deferred under the €50/month total-spend ceiling.



**Source and ingestion status (15 November 2026):** The verified feed-validation run [#43736132184](https://github.com/Kasper77/coresignal/actions/runs/43736132184) identified seven usable sources: Netflix, Airbnb, Meta, Dropbox, Spotify, AWS and Azure. Uber returned HTTP 404, X returned HTTP 403, and GitHub's Atom feed was rejected because it contains a DOCTYPE/ENTITY declaration; those three remain excluded pending re-evaluation. The seven approved feeds have since been registered and ingested into Supabase. The latest verified snapshot contains 74 article records and 12 ranked candidates. One saved Netflix TimeSeries draft passed independent validation; no article has been published and no public site deployment has occurred.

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

**Status:** In progress — M7.1 code foundation (AI ledger, budget guard and settlement hardening) is merged. Supabase Free project, Cloudflare credentials and the three required safety/deployment repository variables are configured. The controlled database migration workflow and its six committed Drizzle migrations have been reviewed; migrations remain unapplied. Cloudflare Pages project creation and hosted validation remain outstanding. M7.2 is merged but not exercised; M7.3 is merged; M7.4 CI is green but PR #21 has a merge conflict and remains unmerged.  
**Decision record date:** 15 November 2026.

#### Implementation checkpoint — 15 November 2026

| Slice | Status | Evidence / remaining work |
| --- | --- | --- |
| M7.1 — Validation foundation | In progress | PR #17 (AI usage ledger/budget guard) and PR #23 (settlement concurrency fix) merged. Supabase Free project created in France; Session pooler connection URI saved securely. Cloudflare Pages deployment token created with Account → Cloudflare Pages → Edit scope; Account ID identified. Supabase and Cloudflare GitHub Actions secrets are configured. Next: configure repository variables, apply migrations through the confirmed workflow, create an OpenAI API key later and add it as `OPENAI_API_KEY`, configure current model pricing, then verify hosted DB operation. |
| M7.2 — Daily pipeline | Merged, not yet exercised | PR #24 is merged and adds the gated daily/manual GitHub Actions pipeline and controlled migration workflow. Hosted-database execution and failure/recovery validation remain outstanding. |
| M7.3 — Static publication site | Merged, not deployed | PR #25 is merged into `main`; CI run [#43715971912](https://github.com/Kasper77/coresignal/actions/runs/43715971912) passed validation, Terraform and container-build jobs. Static export, routes, RSS, sitemap, robots and gated Cloudflare Pages workflow are in `main`. Cloudflare Pages project creation, repository variables, real-content build and public deployment remain outstanding. |
| M7.4 — Editorial redesign | Implemented in PR, visual review pending | PR #21 contains the publication redesign, About/editorial policy, SEO metadata, post-build smoke checks and owner runbook. CI run #43715244643 passed; it will be cleanly integrated after PR #25 merges. Real-content desktop/mobile review still requires a hosted preview. |
| M7.5 — Launch readiness | Not started | Complete provider configuration, real end-to-end publishing, spend/backup/restore/failure tests, accessibility and public launch verification. |

**Latest repository checks:** PR #21 run [#43715244643](https://github.com/Kasper77/coresignal/actions/runs/43715244643) passed `validate`, `terraform-check` and `container-build`. The settlement implementation passed validation, Terraform and container-build in predecessor run [#263](https://github.com/Kasper77/coresignal/actions/runs/43715208523); clean PR #23 is running fresh checks. These checks do not prove provider-backed operation or deployment.

  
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
| D-02 | Target at most €35/month for AI API usage and reserve at least €15 for domain, taxes/FX effects and contingency. Add an application-level usage ledger and stop new calls when recorded usage reaches the allocation; actual provider overruns remain possible and must be recorded. | AI is the principal variable cost; the spend needs to be bounded before generation requests are made, not merely noticed on a billing dashboard afterwards. | When recorded AI usage exhausts or exceeds the allocation, stop new model calls. A provider response can still cost more than its reservation after it has been accepted; record that actual cost and block subsequent calls. Ingestion and ranking may continue, but no unvalidated content can be published. Billing alerts are supplementary, not the primary control. | Actual usage data supports a different allocation while preserving the €50 total ceiling, or the owner explicitly changes the ceiling. |
| D-03 | Use GitHub Actions scheduled and manually triggered workflows instead of an always-on worker during M7. | The daily pipeline is a batch workload. Paying for an always-on process and durable orchestration before there is product demand is unnecessary. | Scheduling is best-effort, not an exact-time SLA. Include manual reruns, concurrency control, idempotency, failure reporting and a last-known-good publication. | The publication needs stronger scheduling guarantees, more complex orchestration or runtime characteristics that justify a paid worker. |
| D-04 | Use Supabase Free PostgreSQL during M7 and preserve the existing PostgreSQL schema/repositories. | The product already uses PostgreSQL and existing persistence logic. A managed free tier avoids paying for Cloud SQL while minimising database migration work. | Respect free-tier capacity, pause and backup limitations. Implement encrypted exports and test restoration. Do not assume production-grade backups or point-in-time recovery. | Capacity, availability, backup or operational needs exceed the free tier, or provider terms change materially. |
| D-05 | Serve the M7 public website as a Next.js static export on Cloudflare Pages Free. | The publication changes once per day. Building the public pages after publication means readers do not need request-time compute or database queries. Static hosting is simpler and cheaper for validation. | The M7 web build reads published data at build time and emits static HTML/assets for the homepage, article pages and editions. The website reflects the last successful build, not arbitrary live database changes. A failed build must not replace the last good deployment. | Reader-facing functionality requires request-time data, personalisation, interactive server features, fresher content or other dynamic capabilities. |
| D-06 | Static export is temporary for M7; preserve the option to return to dynamic Next.js rendering for the M6 Cloud Run architecture. | Static rendering is chosen for its validation economics, not because static-only rendering is a permanent product or architecture requirement. We may need request-time database reads and dynamic behaviour once we invest in production hosting. | Keep domain logic, publication services, repositories and editorial rules independent of the rendering mode. Isolate static build-time data loading from shared business logic. Do not permanently remove the existing standalone/server deployment path or hard-code build-only assumptions into shared packages. | When M7 validation succeeds, or earlier if a concrete dynamic requirement emerges, reassess rendering mode as part of the M6 deployment decision. |
| D-07 | Keep the existing M6 Temporal, worker, container and GCP Terraform implementation in the repository; do not provision it during M7. | It represents the future production path and prior engineering investment. The cost decision is to defer deployment, not throw away the architecture or undo completed work. | No paid GCP infrastructure, Cloud SQL, Cloud Run, GCP load balancer, Cloud Monitoring/Managed Prometheus or Temporal Cloud during validation. Keep documentation honest that code/configuration is not the same as deployed infrastructure. | Reader evidence, growth, availability needs or a new approved budget justify production deployment. |
| D-08 | Preserve the existing editorial pipeline and quality rules: maximum five selected articles per edition, ranking threshold, independent validation and no more than one regeneration retry per draft. | CoreSignal's differentiation is selection and source-grounded editorial quality, not volume. Cost-saving must not weaken the trust boundary or publish unsupported material. | Keep generation bounded by token/output limits. Never publish pending, rejected or unvalidated content. If the AI cap is reached, publish no new AI-generated articles rather than bypassing validation. | Measured editorial results justify a change to selection/quality policy and the owner approves it. |
| D-09 | Treat the website's visual quality as a launch requirement. The experience must feel like a premium technical publication, not a SaaS dashboard or generic AI blog. | CoreSignal is a reader-facing publication. Trust, clarity, distinctiveness and the desire to return are part of the product value; a merely functional list of generated cards undermines that proposition. | Invest in typography, layout, editorial hierarchy, responsive behaviour and useful technical visuals before public launch. Avoid random stock imagery, generic AI visuals, excessive gradients and repetitive dashboard cards. | Design changes should be driven by reader feedback, accessibility findings or measured usability issues, not arbitrary decoration. |
| D-10 | Validate for an initial two-to-three-month period before deciding whether to fund production-scale infrastructure. | We need evidence from actual usage before committing to recurring operational cost. | Measure returning readers, edition/article engagement, topic interest, reader feedback, publication reliability, editorial quality and real cost. Do not optimise only for article volume or deploy more infrastructure simply because it is ready. | At the end of the validation period, or sooner if clear evidence changes the economics or reliability needs. |

#### M7 implementation update — 15 November 2026

The first two implementation slices have been opened as pull requests:

- **M7.1 — AI usage ledger and spending guard:** [PR #17](https://github.com/Kasper77/coresignal/pull/17) is merged. It adds a PostgreSQL AI usage ledger, serialised monthly cost reservations, model-specific EUR pricing configuration, metered Responses API calls for the editorial generation/validation one-shot CLIs, failure-closed behaviour when pricing is missing, and unit/PostgreSQL integration tests. [PR #23](https://github.com/Kasper77/coresignal/pull/23) hardens settlement by taking the same monthly advisory lock used for reservations and adds an overrun regression test. The €35 allocation is an application-level guard: actual provider costs are recorded even if they exceed estimates, after which further reservations are blocked. It is not an absolute provider-enforced billing cap. Supabase project is provisioned, but its connection is not yet configured in GitHub Actions; the owner does not yet have an OpenAI API key; create one later and add it as the `OPENAI_API_KEY` GitHub Actions secret before any AI generation/validation run. Model pricing must also be configured and verified.
- **M7.2 — Daily GitHub Actions workflow:** [PR #24](https://github.com/Kasper77/coresignal/pull/24), cleanly based on `main` after PR #17 merged. Adds a scheduled/manual batch workflow and a separately confirmed migration workflow. Automatic scheduling is disabled unless `CORESIGNAL_M7_ENABLED=true`; manual editorial execution defaults to false and requires explicit opt-in. It calls the existing one-shot commands and does not invoke Temporal. The workflow has no configured database or provider secrets, and no real editorial run has been executed.

**Current verification boundary:** repository CI has been used for application tests/build, Terraform validation and container builds. Always inspect the latest pull-request checks before merging; do not infer deployment readiness from passing CI. The M7.2 workflow has not been run against a hosted database. Static website export/deployment, visual redesign, Supabase provisioning and basic Cloudflare account setup are complete. Supabase and Cloudflare GitHub secrets are now configured. Hosted migrations, repository variables, Pages project creation, domain configuration and backup/restore remain outstanding. The OpenAI API key is explicitly deferred: guide the owner to create it and add `OPENAI_API_KEY` before the first AI-enabled run.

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

The current Next.js application is not a static export today. Its public pages use request-time dynamic rendering (including force-dynamic declarations), query PostgreSQL while serving requests, and the Next.js configuration uses standalone output. That is a server-rendered/runtime deployment shape.

For M7 only, we intend to change the web deployment mode to static export:

- Configure the M7 build for Next.js static export using the supported export configuration.
- Move public page data reads to build time. The build process connects to Supabase, reads published records, and emits static HTML/assets for the homepage, all published articles and all available editions.
- Generate dynamic article-ID and edition-date routes at build time (for example, with generateStaticParams). Handle the initial empty-publication state safely.
- Remove or replace request-time dynamic rendering declarations on routes that must be statically exported; do not leave force-dynamic on M7 static routes.
- Keep the website usable from its last successful deployment even if Supabase is unavailable after the build.
- Validate static export and Cloudflare Pages compatibility against the actual Next.js version in the repository.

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
| M7.1 — Validation foundation | Define deployment/secrets model, provision Supabase Free, apply existing migrations, implement AI usage ledger and application-level spend guard | Existing commands connect to hosted PostgreSQL; usage accounting and spending guard are tested |
| M7.2 — Automated daily pipeline | GitHub Actions schedule/manual dispatch, sequential one-shot commands, concurrency, idempotency and failure reporting | A complete daily edition can be created and safely rerun |
| M7.3 — Static validation website | Implement the M7 static-export adapter, static article/edition routes, SEO/RSS artifacts and Cloudflare Pages deployment | Preview URL serves all public routes as static output |
| M7.4 — Publication design | Premium technical-publication redesign for homepage, articles, archive, About/editorial policy and RSS; responsive design system | Actual content looks polished and consistent on mobile and desktop |
| M7.5 — Launch readiness | SEO/accessibility review, analytics, source attribution, backup/restore, budget and failure-path tests | All public-launch acceptance criteria pass |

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
6. Start with M7.1 and create small, independently testable PRs. Update this roadmap in the same PR whenever a strategy decision, status or acceptance criterion changes.
7. Do not provision paid GCP/Temporal infrastructure or increase the €50/month ceiling without explicit owner approval.

**Latest handoff (15 November 2026):** PR #31 (manual source registration and no-AI ingest/rank workflow) is merged to `main` as squash commit `dcdbabb3f3e165961414645a280fe4f930fddf26`; CI #306 passed in run [#43738407177](https://github.com/Kasper77/coresignal/actions/runs/43738407177). PR #32 (roadmap update) is also merged to `main` as commit `16d10a25cfde758d02984ba3b967baa97d9e4b5a`; CI #308 passed.

The owner manually ran [CoreSignal M7 — Register, ingest and rank, run #1](https://github.com/Kasper77/coresignal/actions/runs/43739169584) successfully. It registered all seven approved feeds and ingested 74 article records: Netflix 10, Airbnb 10, Meta 9, Dropbox 10, Spotify 5, AWS 20 and Azure 10. All 74 were newly inserted, with zero duplicates on this first run. Ranking scored 74 articles and returned 12 candidates; none were skipped for missing category. The top candidates were:
- 80 — Meta Andromeda: Powering the Next Generation of Ads Retrieval Through Model-System Co-Design
- 74 — Netflix: TimeSeries Tiered Storage Journey: Kafka/Flink Streams to Native Cassandra Cold Reads
- 71 — Meta: How We Built TLX: A Hardware-Native GPU Compiler for Production ML at Scale
- 71 — AWS: Validating your DR commitment: From controlled test to real-world readiness
- 71 — Airbnb: Beyond synthetic testing: Capturing and replaying real database workloads at Airbnb

The candidate shortlist is heuristic ranking, not editorial approval. One Azure candidate appears to be sponsored third-party content, so add/review a sponsored-content exclusion before relying on automated selection. Feed metadata and bounded publisher summaries are stored; full article pages/text are not fetched or stored by this ingestion path.

**Current next step:** build a narrow, manual, one-article editorial-preview path targeting the Netflix TimeSeries article (canonical source URL: https://netflixtechblog.com/timeseries-tiered-storage-journey-kafka-flink-streams-to-native-cassandra-cold-reads-e59d597c9d60). It must generate one draft, independently validate it, and save it as a draft only. It must not publish, deploy, or schedule anything. Do not use the existing `.github/workflows/m7-daily-publication.yml` for this first test: that workflow runs the full pipeline and publication, and its ranking selection is not guaranteed to choose the Netflix article. Do not dispatch the daily publication workflow yet.

Before the first AI call, independently verify the configured OpenAI model IDs, current model pricing and budget configuration. Current repository variables were recorded as `OPENAI_MODEL=gpt-6.1-terra`, `OPENAI_VALIDATION_MODEL=gpt-6.1-sol`, with pricing JSON in `AI_MODEL_PRICING_EUR_PER_MILLION`; do not assume those IDs/prices remain valid without checking. The workflow's €35 monthly budget is an application-level guard, not a provider-enforced hard cap. The existing daily workflow has `EDITORIAL_BATCH_SIZE=1` and `EDITORIAL_VALIDATION_BATCH_SIZE=1`, but those limits do not constrain the candidate to the selected Netflix URL. The owner has an OpenAI API key configured and a small initial credit balance; auto-reload was off. No AI calls have been made so far.

Keep `CORESIGNAL_M7_ENABLED=false` and `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=false`. No article has been generated, validated, published or deployed; the Cloudflare Pages project remains empty. Do not provision M6 GCP/Temporal infrastructure or incur new paid resources. The agreed total spend ceiling remains €50/month, with €35/month target allocation for AI.

For the next chat: start by reading this roadmap and inspecting current `main`, open PRs, CI and the relevant worker/editorial code. Continue by implementing the manual one-article draft-preview workflow with tests and no publication side effects. Update this handoff with the resulting PR/run status. The older "owner should manually dispatch ingest/rank" instruction above is superseded by the successful run recorded here.

**Editorial preview implementation (15 November 2026):** PR #34 is merged into `main` as squash commit `2cae0a821d0da760ddb0ae0c0145db072be8ddfe`; CI #318 passed. The manual preview path reuses the existing editorial generation and independent validation cycles, with exact canonical-URL filtering at candidate selection and pending-draft validation. The GitHub Actions entry point is manually dispatched, requires explicit confirmation, targets only the approved Netflix TimeSeries article, caps generation/validation to one article, and invokes no publication or deployment command. When `EDITORIAL_SOURCE_URL` is set, the CLI rejects non-HTTPS URLs and non-Netflix TechBlog hosts; without it, the normal unfiltered daily editorial workflow remains unchanged. The existing €35 application-level metering guard remains in use. Tests cover orchestration filter arguments and PostgreSQL repository filtering. This path is a temporary validation entry point, not a second editorial architecture; the daily workflow continues to use the same reusable services. No AI API call has been made. Official OpenAI documentation currently lists `gpt-6.1-terra` at $1 input / $5 output per million tokens and `gpt-6.1-sol` at $2 / $10 for standard processing; configured EUR rates should still be checked against the account's selected processing tier and current FX before the first call. The workflow remains owner-triggered. [OpenAI pricing](https://developers.openai.com/api/docs/pricing). It reuses the existing editorial generation and independent validation cycles, with exact canonical-URL filtering at both candidate selection and pending-draft validation. The GitHub Actions entry point is manually dispatched, requires explicit confirmation, targets only the approved Netflix TimeSeries article, caps generation/validation to one article, and invokes no publication or deployment command. When `EDITORIAL_SOURCE_URL` is set, the CLI rejects non-HTTPS URLs and non-Netflix TechBlog hosts; without it, the normal unfiltered daily editorial workflow remains unchanged. The existing €35 application-level metering guard remains in use. Tests cover orchestration filter arguments and PostgreSQL repository filtering. This path is a temporary validation entry point, not a second editorial architecture; the daily workflow will continue to use the same reusable services. No AI API call has been made. Before dispatching the workflow, verify the currently configured OpenAI model IDs and official EUR pricing; review the feed summary length and expected cost. The workflow must remain owner-triggered.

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


**Editorial preview failure investigation (15 November 2026):** The second manual preview run (#43743270070) selected the intended Netflix article but created no draft. The workflow was incorrectly green because the editorial cycle records per-article failures without failing the CLI process. The recorded error was `INVALID_MODEL_OUTPUT`: the metered raw HTTP Responses API envelope contains text under `output[].content[]`, while the editorial parser only read the SDK convenience field `output_text`. A focused fix is in progress to support both response shapes and to make the one-article preview command fail unless exactly one draft is generated and independently validated. No publication, deployment or scheduled generation is enabled. The preview must not be rerun until this fix passes CI.

**Editorial validator fix and retry safety (15 November 2026):** PR #39 merged into `main` as `3a5a40c8eefb1cd1260fe945dfdea845f57d352f` after CI passed. The independent validator now extracts text from the raw Responses API `output[].content[]` envelope as well as the SDK `output_text` convenience field, with a regression test. Preview run #3 successfully generated and saved one unpublished draft, but validation failed on the same envelope mismatch; no publication or deployment occurred. The follow-up preview must validate that already-saved draft rather than generate another one. The preview acceptance gate is being adjusted to require exactly one pending draft to be independently validated, instead of requiring a new draft to be generated on every run. The workflow remains manual; no scheduled generation, publication, or deployment is enabled.

**Editorial validation success (15 November 2026):** Manual preview run #4 (`43746984469`) completed successfully on `main` commit `96a50233e2bf9499b1ec29e8512486350e7317c3`. The generation cycle found no new candidates and made no generation call; independent validation found one saved draft and validated it (`draftsFound: 1`, `validated: 1`, `failed: 0`). No publication or deployment was invoked. The next review step is to inspect the complete validated editorial draft. A read-only, manually triggered export workflow is being added to package the validated article as a Markdown artifact; it uses only the database connection and performs no AI calls, publication, or deployment.


**Latest verified position (15 November 2026, after PR #44):** PR #43 added a read-only Markdown export for the already validated editorial draft; PR #44 corrected the artifact upload path and is merged as `9f95d68cc0b4d3f99f5264a9cf4df0956fa5a70b`. CI run [#43754426364](https://github.com/Kasper77/coresignal/actions/runs/43754426364) passed all three jobs (validation, Terraform check and container build). The corrected manual export run [#43755598938](https://github.com/Kasper77/coresignal/actions/runs/43755598938) completed successfully, including the Markdown upload step; artifact `coresignal-editorial-preview` was present (1,963 bytes). The exported preview was downloaded and reviewed. This verifies draft export only.

The seven approved RSS sources are registered and have ingested 74 article records; ranking produced 12 candidates. One Netflix TimeSeries article has one saved draft independently validated (`draftsFound: 1`, `validated: 1`, `failed: 0`). No further AI generation was needed for the successful validation retry. No article has been published. The Cloudflare Pages project exists but remains without a deployment; no custom domain is attached. Supabase Free (France) exists and the six migrations were applied successfully in the earlier migration workflow. The owner previously confirmed the repository secrets/variables required for the validation path, including database, OpenAI and Cloudflare configuration; account-level spend controls, current provider pricing, backup entitlement and restore evidence still require explicit verification.

Keep `CORESIGNAL_M7_ENABLED=false` and `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=false`. Do not run the daily publication workflow, publish the preview draft, enable a schedule, or deploy the site without explicit owner approval. The next safe M7.5 work is to reconcile the launch-readiness runbook with this actual provisioned state, then complete non-destructive checks and identify the owner approvals needed for a first real publication and deployment. The older handoff paragraphs above are historical records; this latest position supersedes their statements that no AI call, Supabase project or Cloudflare project exists.
---
## Deferred implementation — six-stage editorial pipeline
**Status:** Planned — deferred by owner on 15 November 2026. Not implemented yet. This is the next pipeline refinement; it does not authorise enabling the daily schedule or public deployment.

The goal is to make the daily pipeline process only recent, unpublished material, avoid wasting ranking and editorial-generation work on articles already published, and make each stage's outcome visible.

### Agreed six-stage flow

1. **Register and ingest approved feeds.** Continue using the approved source registry and the existing idempotent RSS/Atom ingestion path.
2. **Apply a fourteen-day freshness window.** Only consider articles published within the preceding fourteen days for editorial processing.
3. **Exclude already-published articles.** Compare canonical article URLs against existing publications and remove previously published items before ranking and generation.
4. **Rank the remaining articles.** Apply the existing relevance scoring, ranking threshold, diversity constraints and candidate selection rules.
5. **Generate and independently validate drafts.** Generate only for selected candidates, retain the existing evidence requirements and independent quality gate, and never promote pending or rejected drafts.
6. **Export the editorial review artifact and publish validated articles.** Produce the review/export artifact, then publish only articles that have passed validation, respecting the existing edition limit and idempotency rules.

### Implementation requirements

- Apply freshness and already-published filtering in the database-backed candidate-selection path so stale or previously published records do not consume ranking, generation or validation capacity.
- Use the article's publisher-provided publication timestamp for the fourteen-day window; do not substitute ingestion/discovery time for publication time.
- Use canonical URLs consistently for duplicate-publication exclusion.
- Preserve the current approved-source allowlist, ranking policy, editorial evidence requirements, independent validation, retry limits, AI metering and €35/month AI allocation.
- Keep ingestion idempotent and retain feed records; the freshness filter governs editorial eligibility, not whether historical feed metadata is stored.
- Add explicit per-stage counters to the run summary/logs so an operator can distinguish discovered, inserted, duplicate, stale/out-of-window, already-published, ranked, selected, drafted, validated, rejected and published records.
- Add unit and PostgreSQL integration tests for the freshness boundary, canonical-URL exclusion, reruns and the full stage orchestration.
- Keep the implementation in small PRs with CI green before merge. Update this roadmap with the implementation PR and verified run evidence.

### Acceptance criteria

- Only articles published in the rolling fourteen-day window are eligible for editorial processing.
- Previously published canonical URLs are excluded before ranking and generation.
- A rerun does not create duplicate drafts or publications.
- Only independently validated articles can be published.
- The review artifact is generated and the run reports clear counts for every stage.
- Existing AI budget controls, maximum edition size and publication idempotency remain intact.
- No schedule or Cloudflare deployment gate is enabled as part of this implementation.

**Next action when work resumes:** inspect the current ranking, editorial and publication repository queries; implement the freshness and published-URL filters with tests first, then wire stage-level counts through the worker/workflow and verify the complete flow. This work is intentionally deferred and no implementation was started in this roadmap update.

