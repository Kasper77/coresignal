# M7 GitHub Actions operations

The M7 validation pipeline uses GitHub Actions for scheduled batch execution. It does not use Temporal Cloud or an always-on worker.

## Workflows

- `.github/workflows/m7-ingest-rank.yml` — the single end-to-end daily pipeline: register sources, ingest, rank, generate, independently validate, export the editorial review, publish the edition, build the static website and deploy it to Cloudflare Pages.
- `.github/workflows/m7-static-site.yml` — retained for the special manually confirmed first-publication workflow and emergency standalone static rebuilds. It is no longer triggered by the daily editorial pipeline.
- `.github/workflows/m7-database-migrate.yml` — manually triggered, explicitly confirmed application of committed Drizzle migrations.

## One-action daily publication

The daily pipeline runs at 06:17 UTC as a best-effort schedule and also supports manual execution. It uses non-interactive worker package scripts directly; do not use repository root scripts that call `dotenv -e .env`, because GitHub Actions supplies configuration through environment variables and does not have a local `.env` file.

For a manual end-to-end run, open **CoreSignal M7 — Daily editorial pipeline**, select the `main` branch, and set `confirm_run=true`. That single confirmation authorises metered editorial generation, validation, publication, static export and Cloudflare Pages deployment. No second workflow dispatch or deployment confirmation is required.

Scheduled execution remains disabled unless `CORESIGNAL_M7_ENABLED=true`. When enabled, the scheduled run performs the same complete sequence, including deployment. Keep this variable false until a successful manual end-to-end run has been reviewed.

The editorial CLI already runs draft generation followed by independent validation. The daily workflow therefore calls `editorial:once` exactly once; do not add a redundant `validate:once` call for the same batch. Publication runs only after ingestion, ranking, generation and validation complete successfully. The static website build runs only after publication, and Cloudflare deployment runs only after the static build succeeds.

## Required repository configuration

Keep the scheduled workflow disabled until all credentials, model pricing, database setup and Cloudflare configuration are complete.

Set the repository variable:

- `CORESIGNAL_M7_ENABLED` — literal string `true` enables the full scheduled pipeline, including Cloudflare deployment. Unset/false keeps scheduled runs skipped.

Set the following repository secrets:

- `SUPABASE_DATABASE_URL` — SSL-enabled Supabase PostgreSQL connection string suitable for GitHub-hosted runners. Confirm whether the chosen Supabase endpoint is reachable over IPv4 and use the appropriate connection pooler/session mode for both Drizzle migrations and worker clients.
- `OPENAI_API_KEY` — OpenAI API key for editorial generation and independent validation.
- `CLOUDFLARE_API_TOKEN` — Cloudflare Pages edit token.
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account ID.

Set the following repository variables:

- `OPENAI_MODEL` — exact model identifier selected for generation.
- `OPENAI_VALIDATION_MODEL` — exact validation model identifier; currently required by the workflow.
- `AI_MODEL_PRICING_EUR_PER_MILLION` — JSON pricing map with positive EUR per-million input/output rates for every configured model. Exact identifiers must match the model variables. Verify current provider prices and document the exchange-rate date when converting from USD.
- `NEXT_PUBLIC_SITE_URL` — canonical public website URL, currently `https://coresignal.pages.dev`.
- `CLOUDFLARE_PAGES_PROJECT_NAME` — Cloudflare Pages project name, currently `coresignal`.

The workflow fixes `AI_MONTHLY_BUDGET_EUR=35`, `AI_BUDGET_TIME_ZONE=Europe/Dublin`, editorial batch sizes at five and ranking threshold at 45. The worker application enforces the maximum EUR 35 monthly AI allocation independently of the workflow environment.

## Execution and recovery

The pipeline uses one repository-level concurrency group and does not cancel an active run. Individual pipeline commands must remain idempotent. A failed step stops all later steps; inspect the run logs before manually retrying.

The static website is built from the newly published database edition in the same workflow run. The generated static-site artifact is retained for seven days and the editorial-review artifact for fourteen days. Cloudflare Pages deployment uses the existing Wrangler action from the `apps/web-static` workspace, with the project production branch set to `main`.

GitHub Actions schedules can be delayed or missed; do not promise an exact publication minute. A successful workflow means the editorial pipeline, static build and Cloudflare deployment all completed successfully.

## Spend and safety boundaries

- AI usage remains protected by the application-level EUR 35/month reservation and usage guard. This is not a provider-enforced hard cap for the full EUR 50 all-in project budget.
- Only independently validated articles can be published; pending or rejected drafts are never eligible.
- The existing 14-day publisher-publication-date freshness filter and previously-published canonical URL exclusion remain in force.
- No GCP infrastructure or Temporal Cloud is used during M7. Do not enable M6 Temporal workflows: those Activities are not integrated with the M7 usage ledger.
- `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED` is no longer needed for the daily editorial pipeline. The daily manual confirmation or the scheduled-run gate controls its integrated deployment. The variable remains relevant only to the retained standalone static workflow's first-publication trigger.
