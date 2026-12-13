# M7 launch-readiness runbook

Use this checklist for a fresh deployment. Check current provider settings before running any paid job. See [production operations](operations-m7-github-actions.md).

## 1. Prepare the deployment

Review the commit on main, configure production access and keep the external scheduler paused through the first deployment.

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

The Cloudflare Worker dispatches the daily workflow on `main` with `confirm_run=true`. Pause the Worker trigger to suspend scheduled publication. GitHub has no cron trigger for this workflow.

A confirmed run can incur provider charges and deploy to production. Verify a manual run before enabling scheduled dispatch.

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

- Check that the Worker has no public HTTP trigger.
- A daily dispatch without confirmation skips publication.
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
