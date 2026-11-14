# ADR 0002: TypeScript-first implementation

- Status: Accepted

## Context

The product needs a web application and background workers with shared business contracts.

## Decision

Use TypeScript and Node.js across the application, with strict compiler settings and shared domain types.

## Consequences

- Shared contracts reduce drift between web and worker.
- One primary language simplifies contributor onboarding and tooling.
- Runtime validation remains necessary at external boundaries.
