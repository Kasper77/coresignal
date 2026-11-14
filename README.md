# CoreSignal

**Engineering signal. Zero noise.**

CoreSignal is an automated daily engineering briefing for software engineers, focused on Distributed Systems, Cybersecurity, and Software Architecture.

The product curates a maximum of five high-quality articles per day. Each article distils the core idea, explains why it matters, highlights the key insights, and gives practical takeaways while linking and crediting the original source.

## Repository structure

- `apps/web` — Next.js public site and future admin surface
- `apps/worker` — background processing worker and health endpoints
- `packages/domain` — shared domain types
- `packages/database` — PostgreSQL schema and Drizzle migrations
- `docs/` — architecture and architecture decision records
- `infrastructure/terraform` — planned GCP infrastructure

## Getting started

Requirements: Node.js 22+ and pnpm 10+.

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Run the worker separately:

```bash
pnpm worker:dev
```

The worker exposes `/healthz` and `/readyz` on port 8080 by default (override with `PORT`).

## Database

Set `DATABASE_URL` to a PostgreSQL connection string. Generate the initial migration from the schema, then apply it:

```bash
pnpm db:generate
pnpm db:migrate
```

## Product principles

- Editorial quality beats filling the daily quota.
- Summaries are original, accurate, concise, and source-attributed.
- Publisher terms and access restrictions are respected.
- Retrieved source text is untrusted input.
- Publishing is automatic only after independent quality checks pass.

See [docs/architecture.md](docs/architecture.md), [the ADRs](docs/adr/), and [the initial roadmap](docs/roadmap.md).
