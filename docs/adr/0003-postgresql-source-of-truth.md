# ADR 0003: PostgreSQL as source of truth

- Status: Accepted

## Context

Editorial content, provenance, ranking, workflow outcomes, and publications require durable relational data and transactional constraints.

## Decision

Use PostgreSQL as the authoritative store, with Drizzle ORM and versioned migrations. Use JSONB only for intentionally structured editorial payloads.

## Consequences

- Transactions and unique constraints support idempotency.
- PostgreSQL full-text search is the initial search implementation.
- Add specialized stores only when real product needs justify them.
