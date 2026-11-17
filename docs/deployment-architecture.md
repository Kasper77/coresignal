# CoreSignal production deployment architecture

## Current production topology (M7)

![CoreSignal production deployment architecture](diagrams/production-deployment.svg)

The current production deployment is a GitHub Actions-driven batch pipeline. A GitHub-hosted runner executes the editorial workflow, connects to required external services, builds the static Next.js publication, and deploys the generated files to Cloudflare Pages. This is the current M7 deployment, not the future GCP / Temporal target described in Terraform and M6 documentation.

## Production components

| Component                  | Responsibility                                              | Runtime / boundary       |
| -------------------------- | ----------------------------------------------------------- | ------------------------ |
| GitHub repository          | Source code, workflow definitions, configuration references | GitHub                   |
| GitHub Actions             | CI/CD and one-shot daily editorial pipeline                | GitHub-hosted runner     |
| Approved RSS / Atom feeds  | External content input                                     | Publisher infrastructure |
| OpenAI API                 | Editorial generation and independent validation           | External API             |
| Supabase PostgreSQL        | Persistent system of record                                | Managed PostgreSQL       |
| Next.js static export      | Builds public pages from published database content        | GitHub Actions runner    |
| Cloudflare Pages           | Hosts and serves the generated static website              | Cloudflare edge platform |
| Readers / browsers         | Consume the public publication                             | Internet clients        |

## End-to-end release flow

1. **Trigger:** `.github/workflows/m7-ingest-rank.yml` runs manually after explicit confirmation or on its schedule when `CORESIGNAL_M7_ENABLED=true`.
2. **Preflight:** the runner validates required secrets and variables, model identifiers/pricing, and deployment configuration before metered AI work.
3. **Ingest:** approved sources are registered and their feeds fetched, parsed, normalized, deduplicated, and persisted to PostgreSQL.
4. **Rank:** candidates are filtered by freshness and publication history, then scored and selected.
5. **Generate and validate:** OpenAI generates editorial drafts. Independent validation checks factual support and actionability. Only passing drafts are eligible for publication.
6. **Publish:** at most five validated articles are published into the daily edition in PostgreSQL.
7. **Build:** the static Next.js application reads the published edition from PostgreSQL and creates the static export.
8. **Deploy:** the workflow deploys generated static files to the existing Cloudflare Pages project using Wrangler.
9. **Serve:** Cloudflare Pages delivers the public site over HTTPS to readers.

The workflow is sequential: a failed stage stops later stages. A successful CI validation run is not proof of a successful production publication; verify the actual end-to-end workflow run and public site after deployment.

## Configuration and credentials

The workflow consumes repository secrets for database access, OpenAI access, and Cloudflare deployment, plus repository variables for model identifiers/pricing and site/project configuration. Secret values are supplied to the runner at execution time and must never be committed or embedded in the static output.

The production website is static. PostgreSQL is used during the build to retrieve published content; public browsers do not connect directly to the database.

## Artifacts and recovery

- The static-site build artifact is retained by GitHub Actions for seven days.
- The editorial-review artifact is retained for fourteen days.
- The static build must complete before deployment begins.
- Cloudflare Pages retains prior deployments, which can be used for rollback.
- A failed pipeline must not be treated as a successful publication. Inspect the failed stage before retrying; ingestion and publication operations are designed to be idempotent.

## Related workflows

- `.github/workflows/m7-ingest-rank.yml` — normal end-to-end editorial, publication, static build, and deploy path.
- `.github/workflows/m7-static-site.yml` — manual standalone static rebuild and optional deployment.
- `.github/workflows/m7-database-migrate.yml` — explicitly confirmed database migrations.
- `.github/workflows/m7-validate-sources.yml` — manual source-feed validation.
- `.github/workflows/ci.yml` — pull-request and push validation; not the production deployment pipeline.

## Explicitly outside the current production path

These components are planned or retained in the repository but are not deployed as part of M7:

- Google Cloud Run web service and Temporal worker.
- Google Cloud SQL PostgreSQL.
- Artifact Registry image publishing.
- Secret Manager runtime secret delivery for Cloud Run.
- Temporal Cloud orchestration and daily schedule.

Terraform describes a possible future GCP foundation and is deliberately not applied. The current production topology remains GitHub Actions + Supabase PostgreSQL + OpenAI API + Cloudflare Pages.
