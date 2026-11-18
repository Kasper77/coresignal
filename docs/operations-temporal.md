# Planned durable workflows (M6 — not deployed)

> **Status:** This document describes the deferred Temporal implementation and its local development/target operations. It is not the runbook for the current M7 production pipeline. M7 currently runs as a manually dispatched GitHub Actions workflow, publishes validated articles to Supabase PostgreSQL, builds the static Next.js site, and deploys it to Cloudflare Pages. Temporal is not currently used to orchestrate production editions.

The planned Temporal workflow will coordinate the existing application services as Activities in this order:

1. Ingest enabled RSS/Atom sources.
2. Score unscored articles and select ranked candidates.
3. Generate editorial drafts.
4. Independently validate drafts and apply the existing single-regeneration limit.
5. Publish the UTC edition from validated articles.

Business rules remain in the application services. Temporal stores workflow history and controls retries, timeouts, and scheduling.

## Planned runtime configuration

Set the following environment variables on both the Temporal worker and the workflow client:

| Variable               | Required       | Default / purpose                                   |
| ---------------------- | -------------- | --------------------------------------------------- |
| `TEMPORAL_ADDRESS`     | Yes            | Temporal gRPC endpoint, including port              |
| `TEMPORAL_NAMESPACE`   | Yes            | Temporal namespace                                  |
| `TEMPORAL_API_KEY`     | Temporal Cloud | API key; TLS is enabled automatically when supplied |
| `TEMPORAL_TASK_QUEUE`  | No             | `coresignal-daily`                                  |
| `TEMPORAL_SCHEDULE_ID` | No             | `coresignal-daily-edition`                          |
| `TEMPORAL_DAILY_CRON`  | No             | `0 6 * * *` (06:00 UTC daily)                       |

The worker also requires `DATABASE_URL` and `OPENAI_API_KEY`. It reads the same model, ranking-threshold, and batch-size settings as the one-off commands. Store production credentials in Secret Manager; do not put them in source control or workflow arguments.

A local Temporal development server can be used with `TEMPORAL_ADDRESS=localhost:7233` and `TEMPORAL_NAMESPACE=default`. Temporal Cloud requires an API key and TLS. The namespace and endpoint values are supplied by the Temporal Cloud namespace configuration.

## Run the worker locally or in a future M6 deployment

Run the worker in a dedicated long-lived process:

```bash
pnpm workflow:worker
```

It exposes:

- `GET /healthz` — process liveness.
- `GET /readyz` — readiness after PostgreSQL and Temporal connections have been established and the worker has started polling.
- `GET /metrics` — Prometheus text exposition for low-cardinality Activity execution counters and duration histograms.

The worker handles SIGTERM/SIGINT by stopping polling, draining the Temporal worker, closing the Temporal connection, and closing the PostgreSQL pool. In Cloud Run, deploy it with instance-based CPU allocation and at least one minimum instance so task polling is not suspended by scale-to-zero.

## Start one Temporal workflow manually

```bash
pnpm workflow:start
```

This starts a workflow for the current UTC date. Set `EDITION_DATE=YYYY-MM-DD` to run a specific edition date. The workflow ID is date-scoped, and the publication Activity retains the database-level idempotency guarantee.

## Register the planned Temporal daily schedule

```bash
pnpm workflow:schedule
```

This creates a Temporal Schedule with the configured cron expression (default 06:00 UTC), a 24-hour catch-up window, and SKIP overlap policy. A missed run can be caught up after a short Temporal outage; a new run will not overlap a still-running edition workflow. The schedule is created once; if the ID already exists, the command leaves it unchanged. Use the Temporal UI or CLI to inspect, pause, or modify the schedule.

## Retry and failure behavior

Each pipeline stage is a separate Activity with explicit start-to-close and schedule-to-close timeouts and bounded exponential retries. Database-backed activities rely on the idempotency already implemented in the ingestion, ranking, editorial, and publication repositories. A retry must not create duplicate source articles, ranking rows, drafts, or publication positions.

A successful Activity means its application operation completed; a summary may still report individual source/article failures. Review those summary fields and Temporal workflow history rather than assuming every input item succeeded.

## Container images (CI validation only)

CI builds both images to validate packaging; it does not publish or deploy them. Build locally from the repository root:

```bash
docker build --file apps/web/Dockerfile --tag coresignal-web:local .
docker build --file apps/worker/Dockerfile --tag coresignal-worker:local .
```

The web image uses Next.js standalone output. Its `/healthz` endpoint reports process liveness and `/readyz` checks PostgreSQL. The worker image installs only production dependencies, runs as the non-root `node` user, and exposes its own `/healthz` and `/readyz` endpoints. It must receive the runtime credentials listed above through the deployment platform, not through the image.

CI builds both images on every pull request. It does not publish them to Artifact Registry or deploy them.

## Current deployment boundary

The worker, Activities, Workflow, start command, and Schedule command are in the repository, but they are not deployed or used by the current production pipeline. The live M7 path is GitHub Actions plus Supabase PostgreSQL and Cloudflare Pages. GCP infrastructure, production container publishing/deployment, Temporal Cloud account/namespace provisioning, metrics/tracing, backups, alerting, and M6 production runbooks remain deferred. Do not provision billable infrastructure until project, region, and budget are approved.
