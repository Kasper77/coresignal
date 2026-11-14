# ADR 0008: Use a Temporal Schedule for the daily edition

- Status: Accepted

## Context

CoreSignal must run its ingestion, ranking, editorial generation, independent validation, and publication pipeline once per day. The schedule must survive worker restarts and short service outages and must not create overlapping edition runs.

## Decision

Use a Temporal Schedule to start the `dailyEditionWorkflow` at 06:00 UTC by default. The schedule uses a 24-hour catch-up window and SKIP overlap policy. The cron expression is configurable before schedule creation.

Each stage is a separate Temporal Activity with bounded retries and explicit timeouts. Existing application services remain the owners of business logic; Temporal only orchestrates them.

## Consequences

- Schedule state is stored by Temporal rather than by a process-local timer.
- Workflow progress and Activity retry state survive worker restarts.
- A short Temporal outage can be recovered through the configured catch-up window.
- An edition workflow already running when the next scheduled time arrives is not duplicated.
- Existing database uniqueness constraints and idempotent repositories remain necessary because Activities may be retried.
- Production workers must remain available to poll their Temporal task queue.
