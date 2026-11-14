# ADR 0004: Use Temporal Cloud for durable workflows

- Status: Accepted

## Context

Ingestion, editorial processing, retries, and daily publication span long-running, failure-prone operations. A process restart must not lose workflow progress or cause duplicate publication.

## Decision

Use Temporal Cloud for durable orchestration. Keep business rules in application modules and use Temporal activities as adapters around those modules.

## Consequences

- Workflow execution survives worker restarts.
- Retry, timeout, and cancellation behaviour is explicit.
- Ingestion and editorial work can use separate task queues.
- Activities and publication writes must be idempotent.
- Workers must remain available to poll task queues; Cloud Run scale-to-zero is not suitable for a continuously polling worker.
