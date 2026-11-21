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

## Verified M7 pricing snapshot — 15 November 2026

The successful single-article preview workflow run exposed these configured models and EUR rates:

| Model           | Input EUR / 1M tokens | Output EUR / 1M tokens |
| --------------- | --------------------: | ---------------------: |
| `gpt-6.1-terra` |                  0.95 |                   4.75 |
| `gpt-6.1-sol`   |                  1.90 |                   9.50 |

OpenAI's standard global rates on 15 November 2026 were USD 1.00 / 5.00 for Terra and USD 2.00 / 10.00 for Sol per million input/output tokens. Using the ECB reference rate of EUR 1 = USD 1.1052 on 13 November 2026, the configured EUR rates are approximately 5% above the converted standard rates. This is a deliberate buffer, not a provider quote in EUR. Sources: [OpenAI API pricing](https://developers.openai.com/api/docs/pricing) and [ECB USD reference rate](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html).

**Residency caveat:** the current application code sends Responses API requests to `https://api.openai.com/v1/responses` (global endpoint). OpenAI project data residency is configured per project; Europe processing uses `https://eu.api.openai.com` and adds a 10% uplift for eligible models. The CoreSignal project's selected residency region has not been verified. Before another metered run, confirm the project setting. If it is Europe, update the application endpoint and EUR rates to cover the regional uplift. Sources: [OpenAI data residency](https://developers.openai.com/api/docs/guides/data-residency) and [OpenAI pricing](https://developers.openai.com/api/docs/pricing).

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

## Video rendering budget — separate from AI tokens

The proposed animated article briefings use OpenAI only to create a structured storyboard. A separate renderer (initially evaluating Shotstack) converts that storyboard into an MP4. Rendering is not an OpenAI video-generation request and its charges do not appear in the OpenAI token-usage ledger described above.

Planning estimate from the provider pricing discussed for the M8 prototype (not a verified or guaranteed quote):

- Approximately USD $10 for a 50-minute pay-as-you-go rendering pack.
- At an assumed linear rate, a 30-second render consumes about USD $0.10 of rendering balance.
- One 30-second video per day for 30 days consumes 15 minutes, or approximately USD $3 of rendering balance. The minimum upfront purchase discussed was USD $10, with unused balance described as valid for 12 months.
- These figures depend on the actual rendering profile, provider credit rules, current pricing, taxes and account terms. Verify the provider's current pricing and measure actual credit consumption with a test render before authorising paid use.
- OpenAI storyboard tokens, Cloudflare R2 storage/delivery, and other infrastructure are additional costs.
- Track rendering and storage as separate operating expenses. The existing EUR 50/month overall validation ceiling includes costs beyond OpenAI; review the combined forecast and actual bills before enabling paid video generation.

Do not assume trial credits recur monthly. Confirm the provider's current free-trial terms and avoid paid rendering until the MVP has explicit approval.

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
