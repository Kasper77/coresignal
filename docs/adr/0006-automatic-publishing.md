# ADR 0006: Publish automatically behind quality gates

- Status: Accepted

## Context

The product promise is a dependable daily signal without requiring a human approval step for every article.

## Decision

Publish automatically only after independent validation passes. Failed items are rejected with machine-readable reasons. Do not fill the daily quota with weak content.

## Consequences

- Validation quality and monitoring are product-critical.
- Prompt and model changes require regression evaluation.
- Manual intervention is reserved for operational exceptions, not the normal editorial path.
