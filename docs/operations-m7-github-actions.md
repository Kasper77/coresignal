# M7 GitHub Actions operations

The daily publication uses GitHub Actions and an external Cloudflare Worker.

## Workflows

- `.github/workflows/m7-ingest-rank.yml` registers feeds, ingests and ranks candidates, validates generated drafts, publishes eligible articles and deploys a static site.
- `.github/workflows/m7-static-site.yml` — retained for the special manually confirmed first-publication workflow and emergency standalone static rebuilds. It is no longer triggered by the daily editorial pipeline.
- `.github/workflows/m7-database-migrate.yml` — manually triggered, explicitly confirmed application of committed Drizzle migrations.

## One-action daily publication

The Cloudflare Worker dispatches the daily workflow on `main` with `confirm_run=true`. Pause the Worker trigger to suspend scheduled publication. GitHub has no cron trigger for this workflow.

For a manual end-to-end run, open **CoreSignal M7 — Daily editorial pipeline**, select the `main` branch, and set `confirm_run=true`. That single confirmation authorises metered editorial generation, validation, publication, static export and Cloudflare Pages deployment. No second workflow dispatch or deployment confirmation is required.

Use a scheduled handler with no public HTTP route. Keep the dispatch token in Worker secrets, scope it to this repository and restrict access to the Worker. Verify the trigger and recent invocations in Cloudflare after configuration changes.

The editorial CLI already runs draft generation followed by independent validation. The daily workflow therefore calls `editorial:once` exactly once; do not add a redundant `validate:once` call for the same batch. Publication runs only after ingestion, ranking, generation and validation complete successfully. The static website build runs only after publication, and Cloudflare deployment runs only after the static build succeeds.

## Required repository configuration

Use the production environment for deployment credentials. Restrict its deployment branches to main and remove duplicate repository secrets after verifying the migration. Keep staging credentials separate.

Configure these secrets in the production environment.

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

Only published content belongs in the static site artifact. The workflow retains it for seven days. It does not upload editorial drafts.

Check the published edition after a successful deployment. Treat logs and artifacts as public.

## Spend and safety boundaries

- AI usage remains protected by the application-level EUR 35/month reservation and usage guard. This is not a provider-enforced hard cap for the full EUR 50 all-in project budget.
- Only independently validated articles can be published; pending or rejected drafts are never eligible.
- The existing 14-day publisher-publication-date freshness filter and previously-published canonical URL exclusion remain in force.
- No GCP infrastructure or Temporal Cloud is used during M7. Do not enable M6 Temporal workflows: those Activities are not integrated with the M7 usage ledger.

## Maintainer setup

Review [the owner setup script](../scripts/configure-github.py) from a trusted checkout. It requires Python 3 and GitHub CLI authenticated as the repository owner.

```sh
python3 scripts/configure-github.py
python3 scripts/configure-github.py --apply
```

The first command previews the changes. The second updates repository metadata, restricts Actions and attempts to protect main and the production environment. It never changes visibility or moves secrets. Run it outside the publication window while the external scheduler is paused. Review any partial failures before resuming the scheduler. If the private plan lacks branch protection, repeat after publication. The public pass also requests approval for all external contributors, private vulnerability reporting, secret scanning and push protection.

Verify each setting in GitHub. Keep the owner as the only writer and audit deploy keys, installed apps and webhooks. Require a pull request with resolved conversations for main, block force pushes and deletion, and leave the approval count at zero while there is only one maintainer. A sole author cannot approve their own PR. Do not require checks that run only after merge.

Keep provider credentials in the appropriate environment. Move database, OpenAI, Cloudflare and production video credentials to production. Use separate credentials for staging. Verify names and access before removing old repository credentials. Review the external Worker's routes and cron settings in Cloudflare. Do not expose a public dispatch endpoint.
