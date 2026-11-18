# CoreSignal roadmap

## Current status

| Area | Status |
|---|---|
| M0–M5: foundation, ingestion, ranking, editorial generation, quality gates and publication experience | Complete |
| M6: GCP/Temporal production infrastructure | Deferred; retain the code, but do not provision it during low-cost validation |
| M7: low-cost validation and public launch | End-to-end implementation deployed; first one-action production run succeeded on 2026-11-18; reader validation remains in progress |
| First successful one-action production run | Complete — daily pipeline run #8 succeeded on 2026-11-18 |
| Cloudflare Pages deployment | Complete — run #8 built and deployed the static publication successfully |\n| Independent live-site and reader validation | Pending — inspect the public pages and gather reader feedback |

## Product capabilities delivered

- Approved RSS/Atom source registration and ingestion with canonical-URL deduplication.
- Fourteen-day freshness and already-published exclusions.
- Deterministic, explainable article ranking and candidate selection.
- Structured AI-generated engineering articles with source-backed evidence.
- Independent editorial validation, bounded retry and rejection reasons.
- Idempotent daily publication, archive and article pages.
- Editorial review export and static Next.js website build.
- Single-action Cloudflare Pages deployment is implemented by [PR #58](https://github.com/Kasper77/coresignal/pull/58) and has completed a successful production run.

## Current operating constraints

- Continue manual runs only; scheduled execution remains disabled pending live-site review and explicit approval.
- Maximum five articles per edition; publish only independently validated articles.
- Fourteen-day publisher-timestamp freshness window; exclude already-published canonical URLs.
- AI allocation: €35/month; overall operating ceiling: €50/month.
- Do not provision paid GCP or Temporal infrastructure without explicit approval.

## Next actions

1. Merge [PR #58](https://github.com/Kasper77/coresignal/pull/58) only after its CI passes.
2. Run the daily editorial workflow manually once with `confirm_run=true`; this is intended to generate, validate, publish, build and deploy in one run.
3. Verify the workflow summary, published edition, static build and live Cloudflare site; inspect costs and quality.
4. Keep scheduling disabled until that verification is successful and explicitly approved.
5. Operate the lean M7 setup for the reader-validation period; revisit M6 only when evidence justifies the cost.

## Deferred

GCP/Cloud SQL/Cloud Run provisioning, Temporal Cloud, always-on workers, distributed tracing, multi-region/high-availability infrastructure, paid backups, accounts, comments, subscriptions, personalisation and vector search.

## Working agreement

Use short-lived branches from current `main`, focused PRs, green CI before merge, and update this roadmap when milestone status changes. GitHub is the source of truth for implementation and CI; provider consoles are the source of truth for live deployment.
