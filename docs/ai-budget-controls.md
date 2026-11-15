# AI usage budget controls

This document describes the application-level guard used by the M7 low-cost validation deployment.

## Budget boundary

- The default AI allocation is EUR 35 per calendar month.
- `AI_MONTHLY_BUDGET_EUR` may lower the allocation, but the application rejects values above EUR 35.
- The overall CoreSignal validation budget remains EUR 50/month. This guard only controls OpenAI API usage; infrastructure, domain and tax costs are governed separately.
- The monthly window uses `AI_BUDGET_TIME_ZONE`, defaulting to `Europe/Dublin`.
- If pricing is missing or malformed, the editorial CLI exits before making an API call.

## Model pricing configuration

Configure `AI_MODEL_PRICING_EUR_PER_MILLION` as JSON. Keys must exactly match the model names used by `OPENAI_MODEL` and `OPENAI_VALIDATION_MODEL`. Values are EUR per one million input and output tokens:

```json
{
  "exact-model-name": {
    "inputEurPerMillionTokens": "<positive EUR rate>",
    "outputEurPerMillionTokens": "<positive EUR rate>"
  }
}
```

The placeholder values above are not actual model prices; this is a template, not copy-paste configuration. Before enabling the workflow, look up current OpenAI API prices for each configured model and convert the USD prices to EUR using a documented exchange-rate date. Update the pricing variable whenever a model or provider price changes. Do not put USD amounts into these EUR fields.

Store `OPENAI_API_KEY` as a GitHub Actions secret. Pricing and budget settings are configuration, not credentials, and can be supplied as GitHub Actions variables or environment variables.

## Reservation and settlement behaviour

Every Responses API request made by the M7 one-shot editorial and validation commands goes through `createMeteredResponsesRequest`:

1. Validate that the model has configured EUR input/output rates and that `max_output_tokens` is present.
2. Estimate a conservative input-token reservation from the serialised request size and reserve the full output-token maximum.
3. Atomically reserve the estimated cost in `ai_usage_events` under a PostgreSQL advisory lock for the local usage month. Concurrent workflow runs therefore cannot both reserve against the same remaining budget.
4. Send the request only after the reservation succeeds.
5. On a successful response with valid provider-reported input/output token usage, replace the reservation with the calculated actual cost. Settlement takes the same per-month advisory lock as reservation, so a new reservation cannot race against a stale estimated amount.
6. Release the reservation after an explicit 4xx client error. Retain it after network errors, server errors or responses without valid usage because the provider may have received or processed the request.

A retained reservation is deliberately conservative: it protects the ceiling but can overstate spend after an ambiguous network failure. Inspect the ledger before manually releasing any reservation.

When a reservation would exceed the monthly allocation, `AiMonthlyBudgetExceededError` stops the editorial cycle and is propagated to the CLI. The workflow should fail rather than publish a partially processed new edition. If provider-reported actual cost exceeds the estimate, the actual amount is still recorded because the provider cost has already been incurred; subsequent reservations then see that amount and are blocked if the allocation is exhausted or exceeded.

**Important limitation:** this is a conservative application-level spend guard, not an absolute provider-enforced billing cap. A provider request can cost more than its estimate after it has already been accepted, and that overrun cannot be undone. Keep request/output limits conservative, use provider-side billing alerts or limits where available, and inspect actual provider billing as a secondary control. Do not describe the EUR 35 allocation as an absolute hard cap.

## Ledger inspection

The table records the month, model, operation (generation, validation or regeneration), reserved token maximums, actual token usage when available, cost in integer micro-euros, status and timestamps.

Example monthly breakdown:

```sql
SELECT
  usage_month,
  model,
  operation,
  status,
  COUNT(*) AS requests,
  SUM(budget_cost_micros_eur) / 1000000.0 AS cost_eur
FROM ai_usage_events
GROUP BY usage_month, model, operation, status
ORDER BY usage_month DESC, model, operation, status;
```

A `reserved` row means the request did not reach a safely settled usage state. A `settled` row contains provider-reported tokens and calculated cost. A `released` row is a 4xx request that the client treats as rejected before inference.

## Operational limitations

- The pricing table is operator-maintained. The guard is only as accurate as the configured EUR rates.
- The current meter is for text-only Responses API requests with explicit `max_output_tokens`. Revisit it before enabling other model APIs, modalities, batch discounts, fine-tuned models or pricing variants.
- Input caching discounts are not deducted; the configured standard input rate is applied to all reported input tokens. This is conservative when cached tokens receive a lower price.
- The usage ledger lives in the same PostgreSQL database as the product. Protect it with the database's normal access controls and backups; do not reset it to clear a budget.
- The M7 one-shot editorial and validation CLIs are metered. The paused M6 Temporal Activities still use their own direct model calls and must not be re-enabled for M7 until they use the same guard.
- The EUR 35 AI cap does not itself guarantee a EUR 50 total product bill. Keep hosting on the approved free tiers and review actual total billing monthly.

Before public launch, test the cap with a small configured budget in a non-production database, verify the ledger values, then restore the approved EUR 35 allocation.
