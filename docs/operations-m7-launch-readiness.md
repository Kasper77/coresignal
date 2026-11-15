# M7 launch-readiness runbook

## Current boundary

This runbook describes the owner-operated steps after the M7 code is reviewed and merged. It does not mean the product is deployed.

### Verified environment state — 15 November 2026

This snapshot supersedes older setup-status statements in the historical procedure below:

<!-- prettier-ignore -->
- PRs #17, #23, #24, #25, #26, #29, #43 and #44 are merged into `main`. PR #44 is merge commit `9f95d68cc0b4d3f99f5264a9cf4df0956fa5a70b`; its CI passed all jobs.
- Supabase Free project `coresignal` exists in France. The six Drizzle migrations were applied successfully. Seven approved feeds are registered; 74 article records have been ingested and ranked.
- One Netflix TimeSeries article has a saved draft that passed independent validation. The read-only Markdown export workflow completed successfully after PR #44 fixed its artifact path. The exported artifact was downloaded and reviewed.
- Cloudflare Pages project `coresignal` exists, but it has not received a deployment. No custom domain is attached.
- Supabase Free does not include automatic database backups or point-in-time recovery. The owner must maintain an encrypted off-site logical export and verify a restore into a separate database before public launch ([Supabase backup documentation](https://supabase.com/docs/guides/platform/backups), [plan comparison](https://supabase.com/pricing)).
- Supabase Free projects may be paused after one week of inactivity. Check the project is active before a manual pipeline or static build, and resume it in the dashboard if necessary ([Supabase plan comparison](https://supabase.com/pricing)).
- The owner previously confirmed the required repository secrets and variables for the validation setup. The last successful preview run exposed configured models `gpt-6.1-terra` and `gpt-6.1-sol` with EUR rates of 0.95/4.75 and 1.90/9.50 per million input/output tokens; these are approximately 5% above standard USD prices converted at the 13 November 2026 ECB rate. The OpenAI project residency region and provider-side billing controls remain unverified. The application currently calls the global `api.openai.com` endpoint; if the project is configured for Europe processing, the endpoint and rates must be changed for EU processing and its 10% uplift before another metered run. See [AI budget controls](ai-budget-controls.md) for the pricing snapshot and sources.
- `CORESIGNAL_M7_ENABLED=false` and `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=false` remain the required safe settings. No scheduled daily pipeline, public publication or deployment is authorised by this status update.
- M6 GCP/Temporal infrastructure remains deferred and must not be provisioned under the current €50/month ceiling.

The remaining launch gates include a reviewed real-content static build, an explicitly approved first publication/deployment, visual and accessibility review against deployed output, backup encryption and a successful restore test, rollback verification, cost/account-control verification, and operational failure-path evidence. The procedural sections below are a checklist: skip setup actions already completed, and do not interpret them as approval to incur usage or deploy.

At the time this runbook was written:

- PR #17 (AI usage ledger), PR #23 (AI settlement serialisation) and PR #24 (daily workflow) are merged into `main`.
- PR #25 is the active static-publication PR based on `main`; its full CI run passed, including static route generation, container builds and Terraform validation.
- PR #21 is the editorial redesign PR, stacked on PR #25. Its previous implementation passed CI, but the clean rebase still needs a fresh full CI run and visual QA with real published content.
- No Supabase project, Cloudflare Pages project, production domain, GitHub secret, provider variable or public deployment has been configured.
- The scheduled daily workflow and automatic Cloudflare deployment are disabled by default.
- The M6 GCP/Temporal production architecture remains deferred.

Do not enable schedules, migrate a hosted database, incur OpenAI usage, create a provider resource, attach a domain or deploy to production until the relevant review and approval steps below are complete.

## 1. Merge and release order

Merge the code in dependency order, with CI green on the exact head being merged:

The following are already merged into `main`:

- PR #17 — AI usage ledger and application-level budget guard.
- PR #23 — serialise actual-cost settlement with monthly budget reservations.
- PR #24 — daily GitHub Actions workflow and separately confirmed migration workflow. The schedule/manual execution gates remain disabled until configured and approved.

The remaining code-review and release order is:

1. PR #25 — static publication target, ISO edition-date fix/regression tests, production-output checks, and gated Cloudflare Pages workflow.
2. PR #21 — editorial redesign and M7.5 launch-readiness runbook, based directly on PR #25.

Merge PR #25 before PR #21. Re-run CI after any retarget or conflict resolution.

Retarget stacked PRs to `main` only after the parent PR has merged. Re-run CI after any retarget or conflict resolution. A green PR check verifies repository code; it does not verify a hosted Supabase database, a Cloudflare project, real provider pricing, a live daily run or a public deployment.

## 2. Configure the Supabase validation database

Create the approved Supabase Free project in the agreed region. Before connecting it:

- Confirm the current Free-plan limits, pause behaviour, database size, egress and backup entitlements.
- Configure a strong database credential and preserve it outside the repository.
- Use an SSL-enabled PostgreSQL connection string.
- Check whether the chosen direct or session-pooler connection is reachable from GitHub-hosted runners. The connection must support the application's transaction-scoped advisory lock and normal Drizzle migrations.
- Keep the database isolated to CoreSignal validation. Do not point the workflows at a personal, shared or unrelated production database.

Add the GitHub repository secret:

- `SUPABASE_DATABASE_URL` — server-side PostgreSQL connection string.

Do not add the connection string as a repository variable, `NEXT_PUBLIC_*` variable, source file, workflow output or build artifact. The static-output smoke check rejects the exact database URL if it appears in generated text assets.

### Apply migrations

Review every committed migration before applying it to the hosted database. Take an encrypted database export first. Then run the manual workflow:

`CoreSignal M7 — Database migration`

Set `confirm_migration=true`. A run with the default false value must skip the migration. Verify the workflow log and migration table afterwards. Do not apply migrations automatically as a side effect of the daily publication job.

## 3. Configure and verify AI spend controls

Add the repository secret:

- `OPENAI_API_KEY`.

Add the repository variables:

- `OPENAI_MODEL` — exact generation model identifier.
- `OPENAI_VALIDATION_MODEL` — optional separate validation model identifier.
- `AI_MODEL_PRICING_EUR_PER_MILLION` — pricing object using the schema expected by the application, with positive EUR per-million-token rates for every enabled model and token class.

Before the first live run, verify the current provider price for each configured model and convert it to EUR. Do not copy USD rates into EUR fields or rely on an old estimate. Missing, malformed or non-positive price entries must block model calls.

The M7 workflow sets the application monthly AI budget to EUR 35 and the timezone to Europe/Dublin. The product-wide spend ceiling remains EUR 50/month, leaving at least EUR 15 for domain, taxes/FX and contingency. The application ledger is a protective software control, not a substitute for reviewing actual provider invoices and account spend limits.

Confirm the monthly reservation, settlement and budget-exhaustion behaviour against the real configured models before enabling recurring runs. Keep the first validation period below the cap rather than deliberately exhausting a production account.

## 4. Prepare the first editorial run

Before starting the daily workflow, confirm:

- The database migrations succeeded.
- The source/feed configuration contains the intended feeds and they are reachable.
- The ranking threshold and edition limits match the approved editorial policy.
- Generation and independent validation are enabled and use priced models.
- No pending, rejected or unvalidated draft can be published.
- The current monthly AI budget ledger has the expected starting balance.

The workflow `CoreSignal M7 — Daily publication` has two safe entry paths:

- Scheduled runs are skipped unless the repository variable `CORESIGNAL_M7_ENABLED` is the literal string `true`.
- Manual runs default to `run_pipeline=false`. A manual execution requires the operator to set `run_pipeline=true` and can incur real OpenAI usage.

There is no zero-cost “dry run” that exercises model generation. Treat the first manual execution as a real metered run. Inspect ingestion, ranking, generation, independent validation, publication count and the final edition before enabling the schedule.

Do not enable `CORESIGNAL_M7_ENABLED=true` until at least one manual run has been reviewed end to end and the cost controls have been verified. The scheduled workflow is best-effort; it is not an exact-time publishing SLA.

## 5. Build and inspect the static site before deploying

Add the repository variable:

- `NEXT_PUBLIC_SITE_URL` — the final canonical HTTPS origin, once the domain or approved Pages URL has been selected.

For the first build-only preview, run:

`CoreSignal M7 — Static website`

Use `deploy=false`. This builds the static site and uploads the `coresignal-static-site` artifact without changing the public website. The build requires at least one published article and verifies the generated static output.

Download and inspect the artifact. Confirm:

- Homepage, archive, About/editorial-policy page, published article pages and dated edition pages are present.
- The dated edition page contains the same published story as the corresponding article route.
- Article pages include the big idea, why it matters, key insights, practical takeaways and original-source attribution.
- RSS, `robots.txt` and `sitemap.xml` exist and reference the intended canonical origin and generated pages.
- No database connection string or provider credential appears in HTML, JavaScript, CSS, JSON, source maps, XML or text assets.
- Links, responsive layout, typography and navigation work at mobile and desktop widths.

A successful CI fixture build exercises generated content in a disposable PostgreSQL database. It is not a substitute for inspecting the first artifact built from the real Supabase publication.

## 6. Configure Cloudflare Pages and perform the first deployment

Create or select the approved Cloudflare Pages project only after the build-only preview is reviewed. Confirm current plan limits and any domain/DNS charges before attaching the public domain.

Add the repository secrets:

- `CLOUDFLARE_API_TOKEN` — token scoped to the selected Pages project with the permissions required for deployment.
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account identifier.

Add the repository variable:

- `CLOUDFLARE_PAGES_PROJECT_NAME` — exact existing Pages project name.

Re-run the static workflow manually with `deploy=true` only after the build artifact and project details have been reviewed. Verify the public site over HTTPS, including homepage, article, edition, archive, About, RSS, robots and sitemap. Check canonical URLs, social metadata, 404 behaviour and the custom domain.

The automatic deployment gate must remain off during this first deployment. Only after the manual deployment and rollback have been verified may the owner set `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=true`. Leave it unset or false otherwise.

## 7. Backup and restoration

Do not assume the selected Supabase Free plan includes production-grade backups, point-in-time recovery or a guaranteed restore window. Verify the current entitlement before launch.

Before migrations and before public launch:

1. Produce a PostgreSQL custom-format dump using a dedicated database credential.
2. Encrypt the dump before it leaves the trusted operator environment. Keep the encryption identity separate from the GitHub Actions secrets.
3. Store the encrypted backup in an approved location outside the repository and outside public/static build artifacts.
4. Record the backup timestamp, schema/migration version and checksum.
5. Verify the encrypted file can be decrypted by the designated restore operator.
6. Restore it into a separate empty validation database and run integrity and application-read checks.
7. Record the restore result and the time required.

Supabase recommends its CLI dump command for Free-plan projects. It filters Supabase-managed schemas and supports separate role, schema and data exports; raw `pg_dump` can include managed schemas that complicate restoration. See the [Supabase backup/restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) and [CLI backup documentation](https://supabase.com/docs/guides/platform/backups).

Example operator-side export (requires Docker, the Supabase CLI, `age`, and an approved off-site backup directory):

```bash
set -euo pipefail
umask 077
: "${DATABASE_URL:?Set the source Supabase connection URL}"
: "${AGE_RECIPIENT:?Set the approved age public recipient}"
: "${BACKUP_DIR:?Set an approved off-site backup directory}"
mkdir -p "$BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"

supabase db dump --remote="$DATABASE_URL" --role-only |
  age --encrypt --recipient "$AGE_RECIPIENT" --output "$BACKUP_DIR/coresignal-roles-$timestamp.sql.age"

supabase db dump --remote="$DATABASE_URL" |
  age --encrypt --recipient "$AGE_RECIPIENT" --output "$BACKUP_DIR/coresignal-schema-$timestamp.sql.age"

supabase db dump --remote="$DATABASE_URL" --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes" |
  age --encrypt --recipient "$AGE_RECIPIENT" --output "$BACKUP_DIR/coresignal-data-$timestamp.sql.age"

(
  cd "$BACKUP_DIR"
  sha256sum "coresignal-roles-$timestamp.sql.age" \
    "coresignal-schema-$timestamp.sql.age" \
    "coresignal-data-$timestamp.sql.age" > "coresignal-$timestamp.sha256"
)
```

The encrypted role, schema and data files plus their checksum form one backup set. Keep the private age identity separate from the backup location. Verify the checksum and decryptability before relying on the set.

Test restore only against a separate, empty local Supabase database or a separately provisioned restore project. For a local restore, start a disposable Supabase stack with `supabase init` and `supabase db start`, then decrypt into temporary files with restrictive permissions and restore in the documented order:

```bash
set -euo pipefail
umask 077
: "${AGE_IDENTITY:?Set the approved age private identity}"
: "${RESTORE_DATABASE_URL:?Set a separate empty restore database URL}"
: "${BACKUP_DIR:?Set the directory containing the encrypted backup set}"
: "${BACKUP_TIMESTAMP:?Set the timestamp identifying the backup set}"
temporary="$(mktemp -d)"
trap 'rm -rf "$temporary"' EXIT

age --decrypt --identity "$AGE_IDENTITY" \
  "$BACKUP_DIR/coresignal-roles-$BACKUP_TIMESTAMP.sql.age" > "$temporary/roles.sql"
age --decrypt --identity "$AGE_IDENTITY" \
  "$BACKUP_DIR/coresignal-schema-$BACKUP_TIMESTAMP.sql.age" > "$temporary/schema.sql"
age --decrypt --identity "$AGE_IDENTITY" \
  "$BACKUP_DIR/coresignal-data-$BACKUP_TIMESTAMP.sql.age" > "$temporary/data.sql"

psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file "$temporary/roles.sql" \
  --file "$temporary/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$temporary/data.sql" \
  --dbname "$RESTORE_DATABASE_URL"
```

Do not point `RESTORE_DATABASE_URL` at the live Supabase project. A successful dump is not a successful backup until this restore completes and the application tables/data are verified.
Do not store the private age identity beside the encrypted backup. Do not upload plaintext database dumps or private keys to GitHub Actions artifacts. Repeat the export on an agreed cadence once the publication is live, and test restoration periodically.

## 8. Failure, rollback and cost tests

Before opening the publication to readers, demonstrate these behaviours:

- With `CORESIGNAL_M7_ENABLED` unset or false, a scheduled daily run is skipped.
- A manual daily run with `run_pipeline=false` does not execute the editorial pipeline.
- Missing database credentials, model credentials or model-pricing configuration fail before model calls.
- Exhausting the application AI allowance blocks further model calls; no fallback bypasses the guard.
- A failed generation or validation stage does not run publication.
- An empty published database makes the static build fail rather than emit an empty site.
- A static build failure does not reach the Cloudflare deploy job.
- A manual static run with `deploy=false` creates an artifact but does not deploy.
- A failed deployment leaves the last known-good Pages deployment available.
- An operator can roll back to the prior successful Pages deployment.
- A database restore from an encrypted backup succeeds in a separate database.
- Actual GitHub Actions, OpenAI, database, hosting, domain and tax/FX costs stay inside the EUR 50/month ceiling.

Record the successful test run URLs and the backup/restore evidence in the launch review. Failure reporting currently relies on the GitHub Actions run status and log output; do not assume an email, chat or paging notification has been configured.

## 9. Launch decision

M7 is ready for public validation only when the daily pipeline has completed against the hosted database, the generated content passes editorial review, the static site has been deployed and inspected, the backup restoration test has succeeded, rollback has been demonstrated and actual spend is within budget.

Add lightweight, privacy-conscious analytics only after selecting and reviewing the measurement approach and updating the applicable privacy notice. Do not add invasive tracking or an unapproved paid analytics service by default.

Keep the overall product spend below EUR 50/month. Do not provision the deferred GCP/Temporal M6 architecture, enable paid add-ons, increase the budget or enable automatic deployment without explicit owner approval.
