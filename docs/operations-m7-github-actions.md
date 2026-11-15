# M7 GitHub Actions operations

The M7 validation pipeline uses GitHub Actions for scheduled batch execution. It does not use Temporal Cloud or an always-on worker.

## Workflows

- `.github/workflows/m7-daily-publication.yml` — daily RSS ingestion, ranking, editorial generation, independent validation and publication.
- `.github/workflows/m7-database-migrate.yml` — manually triggered, explicitly confirmed application of committed Drizzle migrations.

The daily pipeline runs at 06:17 UTC as a best-effort schedule and also supports manual execution. It uses non-interactive worker package scripts directly; do not use the repository root scripts that call `dotenv -e .env`, because GitHub Actions supplies configuration through environment variables and does not have a local `.env` file.

The editorial CLI already runs draft generation followed by independent validation. The daily workflow therefore calls `editorial:once` exactly once; do not add a redundant `validate:once` call for the same batch. It runs publication only after ingestion, ranking, and editorial generation/validation complete successfully.

## Required repository configuration

Keep the scheduled workflow disabled until all credentials, model pricing and database setup are complete.

Set the repository variable:

- `CORESIGNAL_M7_ENABLED` — set to the literal string `true` only when the public validation pipeline is ready to run automatically. Unset/false keeps the scheduled job skipped.

Set the following repository secrets:

- `SUPABASE_DATABASE_URL` — SSL-enabled Supabase PostgreSQL connection string suitable for GitHub-hosted runners. Confirm whether the chosen Supabase endpoint is reachable over IPv4 and use the appropriate connection pooler/session mode for both Drizzle migrations and the worker clients.
- `OPENAI_API_KEY` — OpenAI API key for editorial generation and independent validation.

Set the following repository variables:

- `OPENAI_MODEL` — exact model identifier selected for generation. Required; there is no workflow default.
- `OPENAI_VALIDATION_MODEL` — optional exact model identifier for validation; when empty, the application uses `OPENAI_MODEL`.
- `AI_MODEL_PRICING_EUR_PER_MILLION` — JSON pricing map with positive EUR per-million input/output rates for every configured model. The exact identifiers must match the model variables. Look up current provider prices and document the exchange-rate date when converting from USD; do not copy USD amounts into EUR fields.

The workflow fixes `AI_MONTHLY_BUDGET_EUR=35`, `AI_BUDGET_TIME_ZONE=Europe/Dublin`, edition batch size at five and ranking threshold at 45. The worker application enforces the maximum EUR 35 AI allocation independently of the workflow environment.

## Safe enablement sequence

1. Create and secure the Supabase project; apply migrations through the manually triggered migration workflow with `confirm_migration=true`.
2. Configure the GitHub secrets and variables listed above. Review the exact model identifiers and EUR prices. Do not enable the schedule until model pricing is complete.
3. Trigger `CoreSignal M7 — Daily publication` manually with `run_pipeline=true` for a controlled run. This is a real run and can incur OpenAI usage.
4. Inspect ingestion, ranking, generation, validation, usage ledger and publication results. Confirm the published edition contains only validated articles and at most five selections.
5. Set `CORESIGNAL_M7_ENABLED=true` only after the controlled run succeeds and the static-site build/deployment workflow is ready to be chained in the next M7 slice.

The daily workflow has a repository-level concurrency group and does not cancel an active run. Individual pipeline commands must remain idempotent. A failed run stops subsequent steps; inspect logs before manually retrying. GitHub Actions schedules can be delayed or missed, so readers must not be promised a precise publication minute.

## Limitations and spend safety

- This is a daily data-pipeline workflow only. It does not yet build or deploy the static website; that is the next M7 implementation slice.
- There is no live Supabase project, OpenAI key, model price configuration, or Cloudflare deployment configured by this change.
- The EUR 35 application guard is an AI API reservation/usage control, not a hard guarantee for the complete EUR 50 all-in bill. Hosting must remain on approved free tiers and actual total spend must be checked monthly.
- Do not enable M6 Temporal workflows during M7: those Activities are not yet integrated with the M7 usage ledger.
- The manual dispatch input defaults to false. A human must explicitly opt into a real AI-spending run.
