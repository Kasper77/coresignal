# Daily editorial pipeline

The workflow entry point is `.github/workflows/m7-ingest-rank.yml`. A manually confirmed run is intended to perform the complete publication path; a failed step stops all later steps.

## Pipeline stages

1. **Preflight and runtime setup** — Verify database, OpenAI model/pricing and deployment configuration before installing dependencies or making any model call.
2. **Register approved sources** — Idempotently upsert the curated RSS/Atom feed allowlist so the worker uses only approved publishers.
3. **Ingest feeds** — Fetch and parse publisher feeds, normalise article metadata and canonical URLs, and persist new records without duplicating existing articles.
4. **Apply editorial eligibility filters** — Restrict candidates to publisher publication dates within the rolling fourteen-day window and exclude canonical URLs already published.
5. **Rank and select candidates** — Apply the deterministic weighted relevance/applicability/novelty/depth/impact score, minimum score of 45 and diversity limits to select a bounded batch.
6. **Generate editorial drafts (OpenAI)** — Use the configured `OPENAI_MODEL` through the Responses API and Structured Outputs to create source-grounded engineering articles with the required sections, evidence anchors and practical takeaways.
7. **Independently validate drafts (OpenAI)** — Use `OPENAI_VALIDATION_MODEL` for a separate structured review of factual support and actionability; only passing drafts become publishable, with at most one bounded regeneration attempt.
8. **Export and publish** — Produce the downloadable Markdown editorial-review artifact, then publish only validated articles into the idempotent daily edition, with a maximum of five articles.
9. **Build and deploy the website** — Build the static Next.js export from the published edition and deploy the generated files to the configured Cloudflare Pages project.

## OpenAI model configuration

| Purpose                | Configuration             | Why it is used                                                                                                         | Goal                                                                      |
| ---------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Editorial generation   | `OPENAI_MODEL`            | A model suited to following a detailed editorial schema and producing coherent, evidence-constrained technical writing | Turn selected source summaries into useful, original engineering articles |
| Independent validation | `OPENAI_VALIDATION_MODEL` | A separately configured reviewer model provides an independent check rather than trusting the generator's own output   | Reject unsupported claims or weak takeaways before publication            |

The workflow reads model identifiers from GitHub repository variables; the workflow file does not hard-code them. The last recorded repository configuration in the roadmap history was `gpt-6.1-terra` for generation and `gpt-6.1-sol` for validation, but those values must be treated as historical until checked in current repository settings. The workflow requires both model variables and a matching `AI_MODEL_PRICING_EUR_PER_MILLION` map.

## Safety and operating limits

- AI calls are metered against the application-level €35 monthly budget in the Europe/Dublin time zone; the overall project ceiling remains €50/month.
- The editorial batch and validation batch are capped at five; publication never exceeds five articles.
- No pending or rejected draft can be published.
- A failed stage prevents downstream publication/build/deployment.
- Manual dispatch requires `confirm_run=true`; scheduled execution remains disabled unless `CORESIGNAL_M7_ENABLED=true`.
- A successful CI run is not proof of a successful live publication or deployment; verify the actual end-to-end run and public site.

## Related workflows

- `.github/workflows/m7-ingest-rank.yml`: single-action daily editorial, publication and deployment path (PR #58).
- `.github/workflows/m7-static-site.yml`: standalone first-publication/manual rebuild path; not the normal daily path.
- `.github/workflows/m7-database-migrate.yml`: explicitly confirmed database migrations.
