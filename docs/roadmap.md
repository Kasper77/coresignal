# Initial delivery plan

## Sprint 1 — Repository and runtime foundation

**Goal:** A contributor can start the web app and worker locally, share domain types, connect to PostgreSQL, and rely on CI for baseline validation.

### Backlog

1. Establish the pnpm TypeScript monorepo.
2. Create the Next.js public-site shell and responsive layout.
3. Create a long-running worker process with health endpoints and structured logs.
4. Establish the PostgreSQL schema, Drizzle configuration, and migration path.
5. Define shared domain types for categories, sources, raw articles, and editorial articles.
6. Add linting, formatting, typechecking, and a first domain test.
7. Add GitHub Actions CI.
8. Document the system architecture and initial ADRs.
9. Add a Terraform foundation placeholder; provision GCP only after project/region and budget inputs are known.

### Acceptance criteria

- `pnpm dev` starts the web application.
- `pnpm worker:dev` starts the worker and it remains running.
- Worker `/healthz` and `/readyz` return HTTP 200.
- Web and worker can import shared domain types.
- Drizzle can generate and apply migrations when PostgreSQL is available.
- Lint, typecheck, tests, build, and formatting checks run in CI.

### Explicitly out of scope

- Actual feed ingestion and publisher-specific parsers.
- OpenAI editorial generation and quality scoring.
- Temporal workflows and schedule configuration.
- Public article pages, search, subscriptions, and the admin experience.
- Production GCP provisioning and deployment.

These are deliberately deferred until the foundation is dependable. Do not add empty packages or speculative abstractions for future work.
