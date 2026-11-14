# CoreSignal delivery roadmap

This document is the source of truth for CoreSignal's delivery milestones, current status, and implementation pull requests. The plan is organised around end-to-end capabilities rather than calendar-based sprints.

## Current status

| Milestone                                         | Scope                                                                             | Status      | Implementation                                                                                 |
| ------------------------------------------------- | --------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| M0 — Engineering foundation                       | TypeScript monorepo, web and worker skeletons, PostgreSQL, shared domain, CI      | Complete    | [PR #1](https://github.com/Kasper77/coresignal/pull/1)                                         |
| M1 — RSS ingestion                                | RSS/Atom discovery, parsing, normalisation, deduplication, PostgreSQL persistence | Complete    | [PR #2](https://github.com/Kasper77/coresignal/pull/2)                                         |
| M2 — Article intelligence                         | Relevance scoring, ranking, candidate selection                                   | Complete    | [PR #4](https://github.com/Kasper77/coresignal/pull/4)                                         |
| M3 — Editorial generation                         | Structured engineering drafts with source-backed evidence and persistence         | Complete    | [PR #5](https://github.com/Kasper77/coresignal/pull/5)                                         |
| M4 — Editorial quality gates                      | Independent validation, retries, rejection reasons                                | Complete    | [PR #7](https://github.com/Kasper77/coresignal/pull/7)                                         |
| M5 — Daily editions and public reading experience | Edition selection, publication, public article pages                              | In progress | [Branch: feat/daily-editions](https://github.com/Kasper77/coresignal/tree/feat/daily-editions) |
| M6 — Production readiness                         | Durable workflows, GCP deployment, observability and operations                   | Planned     | Not started                                                                                    |

**Current position:** M0–M4 are complete and merged into `main`. M5 is in progress on `feat/daily-editions`; its first vertical slice covers publication selection, idempotent persistence, and the public reading path. Completed milestones link to the pull request that delivered them.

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

**Status:** In progress · [Branch: feat/daily-editions](https://github.com/Kasper77/coresignal/tree/feat/daily-editions)

Turn validated editorial articles into the daily CoreSignal publication.

Implemented in the current vertical slice:

- Select only validated articles above the configured ranking threshold.
- Select at most five articles and prefer category and publisher diversity without lowering the quality threshold.
- Persist publication positions with a database uniqueness constraint and an advisory transaction lock per edition date.
- Make repeat publication for an existing date a no-op.
- Add the `pnpm publish:once` command, with an optional `EDITION_DATE` override.
- Render the latest edition, dated editions, an archive, and individual article pages from PostgreSQL.
- Present original-source attribution and a direct publisher link; provenance anchors are not displayed.

Remaining before M5 is complete:

- Pass CI and PostgreSQL integration tests on the branch.
- Run the first real publication cycle against the configured local database and inspect the public site.
- Confirm the daily scheduling and operating workflow before treating publication as unattended.

Search can start with PostgreSQL full-text search. Vector search is deferred until there is evidence that it materially improves discovery.

### M6 — Production readiness and operations

**Status:** Planned

Move from a working product slice to a dependable operated service.

Planned scope:

- Introduce Temporal Cloud for durable ingestion, editorial, and edition workflows, with idempotent activities and bounded retries.
- Provision GCP infrastructure using Terraform.
- Deploy the web and worker to Cloud Run and PostgreSQL to Cloud SQL.
- Configure service identities, secrets, networking, backups, and environment separation.
- Ensure worker capacity and billing settings support the chosen workflow execution model.
- Add OpenTelemetry traces, metrics, structured logs, operational dashboards, and actionable alerts.
- Add deployment automation, rollback procedures, and cost controls.

Production infrastructure should be provisioned only after the GCP project, region, and budget are agreed.

## Delivery conventions

CoreSignal is developed using trunk-based development:

1. Agree on one small vertical slice and its acceptance criteria.
2. Create a short-lived feature branch from the latest `main`.
3. Implement the functionality and relevant tests together.
4. Open a focused pull request; CI must pass before merge.
5. Squash merge into `main`, then delete the feature branch.
6. Update this roadmap in the same PR when milestone status or scope changes.

Keep changes small and independently releasable. Avoid long-lived feature branches, speculative abstractions, and unrelated refactoring in a vertical-slice PR.
