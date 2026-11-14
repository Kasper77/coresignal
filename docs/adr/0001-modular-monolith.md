# ADR 0001: Start with a modular monolith

- Status: Accepted

## Context

The initial product has a small team and a limited number of workflows. Premature service boundaries would add deployment and operational overhead before scale or independent ownership requires them.

## Decision

Use one pnpm monorepo with separately deployable Next.js web and Node.js worker applications, sharing domain and infrastructure packages. Keep business capabilities modular inside the codebase.

## Consequences

- Clear module boundaries without distributed-system overhead.
- Web and worker can scale/deploy independently.
- Extract a service only when scaling, ownership, or fault isolation provides a concrete reason.
