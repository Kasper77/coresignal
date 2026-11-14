# CoreSignal delivery roadmap

This document is the source of truth for CoreSignal's delivery milestones, current status, and implementation pull requests. The plan is organised around end-to-end capabilities rather than calendar-based sprints.

## Current status

| Milestone                                         | Scope                                                                             | Status   | Implementation                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------- | -------- | ------------------------------------------------------ |
| M0 — Engineering foundation                       | TypeScript monorepo, web and worker skeletons, PostgreSQL, shared domain, CI      | Complete | [PR #1](https://github.com/Kasper77/coresignal/pull/1) |
| M1 — RSS ingestion                                | RSS/Atom discovery, parsing, normalisation, deduplication, PostgreSQL persistence | Complete | [PR #2](https://github.com/Kasper77/coresignal/pull/2) |
| M2 — Article intelligence                         | Relevance scoring, ranking, candidate selection                                   | Next     | Not started                                            |
| M3 — Editorial generation                         | Original, structured engineering summaries                                        | Planned  | Not started                                            |
| M4 — Editorial quality gates                      | Independent validation, retries, rejection reasons                                | Planned  | Not started                                            |
| M5 — Daily editions and public reading experience | Edition selection, publication, public article pages                              | Planned  | Not started                                            |
| M6 — Production readiness                         | Durable workflows, GCP deployment, observability and operations                   | Planned  | Not started                                            |

**Current position:** M0 and M1 are merged into `main`. M2 is the next vertical slice. Completed milestones link to the pull request that delivered them; planned milestones receive a PR link when their implementation is merged.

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

**Status:** Next

Turn the raw article pool into a ranked set of editorial candidates.

Planned scope:

- Define a deterministic scoring contract and persist each evaluation, including the model/rule version where applicable.
- Implement the initial weighted scoring model from [the architecture decision](architecture.md#editorial-ranking):
  - Relevance: 30%
  - Practical applicability: 25%
  - Novelty/originality: 20%
  - Technical depth: 15%
  - Industry impact: 10%
- Make thresholds and scoring weights configurable rather than burying them in worker code.
- Build a small, labelled evaluation dataset so ranking quality can be reviewed and calibrated.
- Select ranked candidates while suppressing duplicate or near-duplicate stories and avoiding excessive concentration by source or category.

**Acceptance criteria:**

- The same input and scoring configuration produce the same score and ordering.
- Every evaluation is traceable to its input article and scoring version.
- Candidate selection is deterministic, explainable, and covered by tests.
- A labelled evaluation set can be used to inspect ranking quality before enabling automatic downstream processing.

The weights are starting hypotheses, not assumed-to-be-correct truths. We should calibrate them against the labelled dataset.

### M3 — Editorial generation

**Status:** Planned

Generate the CoreSignal article from a selected candidate and its permitted source material.

Planned scope:

- Integrate the OpenAI API behind an application-owned editorial interface.
- Version prompts and record the model/prompt configuration used for each draft.
- Produce original summaries in English, ideally 400–700 words and always under 1,000.
- Follow the agreed editorial structure: headline, big idea, why it matters, key insights, practical takeaways, and original-source attribution.
- Include at least three practical takeaways grounded in the source.
- Preserve technical nuance and treat retrieved source content as untrusted input.

### M4 — Independent editorial quality gates

**Status:** Planned

Prevent weak or unsafe generated content from reaching publication.

Planned scope:

- Validate the editorial schema, length, required sections, and minimum takeaways.
- Check source attribution and that claims and takeaways are supported by the permitted source material.
- Detect malformed, incomplete, duplicate, or materially inaccurate drafts.
- Apply bounded retry behaviour (at most one regeneration attempt initially).
- Persist pass/fail outcomes and machine-readable rejection reasons.
- Publish only content that passes every required gate; no manual approval step on the normal path.

### M5 — Daily editions and public reading experience

**Status:** Planned

Turn validated editorial articles into the daily CoreSignal publication.

Planned scope:

- Select between zero and five eligible articles per daily edition; five is a maximum, not a quota.
- Balance categories and publishers without lowering the quality threshold.
- Make edition creation and publication idempotent.
- Build public article pages and daily edition/archive navigation in the Next.js application.
- Present clear source attribution and links to original publishers.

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
