# M7 static website build and deployment

## Workflow

`.github/workflows/m7-static-site.yml` builds the M7 Next.js static export after a successful daily publication workflow on `main`. It can also be triggered manually.

For workflow-run-triggered builds, the workflow verifies that the upstream `Run daily CoreSignal pipeline` job itself completed successfully. A skipped daily job is not sufficient to trigger a build or deployment.

The build:

- Connects to Supabase using the server-only `SUPABASE_DATABASE_URL` secret.
- Requires at least one published article so an empty publication cannot replace the last known-good site.
- Generates `apps/web-static/out` and uploads it as a short-lived GitHub Actions artifact.
- Requires an absolute public URL when a production deployment is enabled.

The deployment job is disabled by default. Deployment-write permission is scoped to that job only, and production Pages deploys are serialised so two releases cannot deploy concurrently. A successful build does not automatically deploy until the repository variable `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED` is set to the literal string `true`, or a manual workflow dispatch explicitly sets `deploy=true`.

## Required GitHub configuration

Repository secrets:

- `SUPABASE_DATABASE_URL` — SSL-enabled Supabase PostgreSQL connection string for the build.
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with the permissions required to deploy to the selected Pages project.
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account identifier.

Repository variables:

- `NEXT_PUBLIC_SITE_URL` — canonical absolute origin for the public website, such as the custom domain once selected.
- `CLOUDFLARE_PAGES_PROJECT_NAME` — existing Cloudflare Pages project name.
- `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED` — leave unset/false until the project, domain, credentials and first manual static build have been validated. Set to `true` to deploy after each successful daily pipeline.

No credentials or provider projects are created by this repository change. Do not enable automatic deployment until the required account-specific settings exist and the owner has reviewed the first static build.

## Manual preview and deployment

1. Provision the Supabase Free project and apply reviewed migrations.
2. Configure `SUPABASE_DATABASE_URL` and verify that at least one approved article is published.
3. Configure `NEXT_PUBLIC_SITE_URL` to the chosen canonical origin.
4. Run the workflow manually with `deploy=false` to build and inspect the artifact without deploying.
5. If the build is correct, configure the Cloudflare token, account ID and Pages project name.
6. Run the workflow manually with `deploy=true` to deploy the inspected static output.
7. Verify the homepage, article and edition pages, archive, RSS, robots and sitemap from the public URL. Confirm HTTPS and canonical metadata.

After the first successful deployment, set `CORESIGNAL_M7_STATIC_DEPLOY_ENABLED=true` to deploy the next static build after each successful daily publication workflow.

## Safety and recovery

- The Next.js static export reads the database at build time only. Never expose `DATABASE_URL` or provider credentials to browser code or static files.
- The build must succeed before the deploy job runs. A failed static build therefore cannot upload a replacement site.
- Cloudflare Pages keeps previous deployments available for rollback. Document the selected deployment and verify rollback before launch.
- If deployment fails, keep serving the last successful deployment and investigate the workflow logs.
- A manual run with `deploy=false` creates an artifact only; it does not change the public site.
- Keep the overall product spend under EUR 50/month. Cloudflare Pages hosting is expected to use the Free tier; verify current account limits and DNS/domain charges.
- Never create a new Cloudflare Pages project, attach a domain, or enable paid add-ons without owner approval.
