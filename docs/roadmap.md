# CoreSignal roadmap

## Current status

| Area | Status |
|---|---|
| M0–M5: foundation, ingestion, ranking, editorial generation, quality gates and publication experience | Complete |
| M6: GCP/Temporal production infrastructure | Deferred; retain the code, but do not provision it during low-cost validation |
| M7: low-cost validation and public launch | End-to-end implementation deployed; first one-action production run succeeded on 2026-11-18; reader validation remains in progress |
| First successful one-action production run | Complete — daily pipeline run #8 succeeded on 2026-11-18 |
| Cloudflare Pages deployment | Complete — run #8 built and deployed the static publication successfully |
| Independent live-site and reader validation | Pending — inspect the public pages and gather reader feedback |

## Product capabilities delivered

- Approved RSS/Atom source registration and ingestion with canonical-URL deduplication.
- Fourteen-day freshness and already-published exclusions.
- Deterministic, explainable article ranking and candidate selection.
- Structured AI-generated engineering articles with source-backed evidence.
- Independent editorial validation, bounded retry and rejection reasons.
- Idempotent daily publication, archive and article pages.
- Editorial review export and static Next.js website build.
- Single-action Cloudflare Pages deployment is implemented by [PR #58](https://github.com/Kasper77/coresignal/pull/58) and has completed a successful production run.

## Current operating constraints

- Continue manual runs only; scheduled execution remains disabled pending live-site review and explicit approval.
- Maximum five articles per edition; publish only independently validated articles.
- Fourteen-day publisher-timestamp freshness window; exclude already-published canonical URLs.
- AI allocation: €35/month; overall operating ceiling: €50/month.
- Do not provision paid GCP or Temporal infrastructure without explicit approval.

## Next actions

1. Merge [PR #58](https://github.com/Kasper77/coresignal/pull/58) only after its CI passes.
2. Run the daily editorial workflow manually once with `confirm_run=true`; this is intended to generate, validate, publish, build and deploy in one run.
3. Verify the workflow summary, published edition, static build and live Cloudflare site; inspect costs and quality.
4. Keep scheduling disabled until that verification is successful and explicitly approved.
5. Operate the lean M7 setup for the reader-validation period; revisit M6 only when evidence justifies the cost.

## Planned product milestone

### M7.x: AI article selection priority

**Status:** Product decision captured; implementation status must be verified separately. Do not assume the production selector already enforces this rule.

**Selection rule:**
- Publish exactly five independently validated articles per daily edition, subject to there being at least five eligible candidates.
- If at least one eligible AI-related article exists among the crawled/scanned candidates, include at least one in the five selected articles.
- If no eligible AI-related article exists, publish the five best eligible articles under the existing ranking and editorial rules.
- Do not impose a fixed AI quota beyond the minimum-one preference; additional AI-related articles may be selected naturally when they rank well.
- Determine whether an article is AI-related from its content and subject matter, not merely from the publisher's identity or reputation.
- Preserve the fourteen-day freshness window, canonical-URL deduplication, independent editorial validation and existing quality gates.
- Do not change ranking weights or pad an edition with low-quality articles to satisfy the AI preference.

**Acceptance criteria:**
- The selector includes at least one eligible AI-related article whenever one is available in the eligible candidate pool.
- The selector falls back to the normal best-ranked eligible articles when no eligible AI-related candidate exists.
- The edition contains no more than five articles and every published article passes existing validation.
- Tests cover AI candidate available, no AI candidate available, multiple AI candidates, and insufficient eligible candidates.

### M8: Animated article briefings

**Status:** MVP implementation in draft PR [#65](https://github.com/Kasper77/coresignal/pull/65). The staging render, R2 delivery, and provider cost/quality review remain open.

**Implemented**
- Link a briefing to a published article with its own lifecycle and a 60-day expiry.
- Generate a validated 15–30 second storyboard under the existing OpenAI budget. Render article-specific diagrams and animations in a branded Shotstack HTML5 edit.
- Resume delayed renders by their stored render ID. Download the MP4, upload it to R2, and mark the briefing ready only after the upload succeeds.
- Expose only a ready, unexpired briefing through an HTTPS media base URL. The static and dynamic article routes hide the player until video metadata loads and remove it if the media fails or expires.
- Delete expired R2 objects before marking their records expired. Failed deletes remain eligible for cleanup.

**Guardrails**
- Processing requires explicit `BRIEFINGS_ENABLED=true` and submits or reconciles at most one article per invocation. The worker checks an outstanding render before selecting an article from the newest published edition.
- Shotstack stage is the default. Production rendering requires explicit approval and a credit/cost review. Keep staging credentials, database, media bucket, and static export separate from production.
- Persist the R2 object key and disable Shotstack's permanent hosting for new renders.
- Run the briefing worker independently from publication. A missing briefing migration or media lookup must leave the article readable.

**Staging verification**
1. Apply migration `0007` to the staging database and provide a published, validated article. Export the stage Shotstack key, scoped R2 credentials, and metered OpenAI model pricing using the variable names in `.env.example`. Use an HTTPS delivery endpoint on the staging bucket.
2. Run `pnpm --filter @coresignal/worker briefings:once` with `BRIEFINGS_ENABLED=true`. The worker polls in a bounded loop. If a render stays in progress or the download/upload fails, rerun with the same configuration to resume the stored render ID. An unconfirmed submission needs provider-account reconciliation before retry.
3. Build the static export with `R2_PUBLIC_BASE_URL` set to that bucket's HTTPS delivery URL. Check the article using the exported site and review the MP4's duration, factual accuracy, legibility, and credit use. The export picks up newly ready videos on subsequent builds.
4. Configure the bucket to expire objects under `briefings/` after 60 days, including objects left behind by an interrupted upload/DB update. Run `pnpm --filter @coresignal/worker briefings:once --cleanup-only` independently to synchronize expired database records. Use the same database, bucket, and Shotstack environment as the generator. The cleanup command needs R2 and PostgreSQL credentials and does not call Shotstack or OpenAI.

**GitHub Actions**
- For the staging preview, dispatch **CI** on `feat/m8-animated-briefings`. The `m8-staging` environment supplies `SHOTSTACK_API_KEY` (Sandbox), `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. The job reuses the repository's OpenAI and Cloudflare account configuration, creates a temporary database, and publishes the MP4 link and artifact in the run summary.
- For the live edition, apply migration `0007` and configure a separate production bucket and its HTTPS delivery URL. Set repository variables `M8_PRODUCTION_R2_BUCKET` and `M8_PRODUCTION_R2_PUBLIC_BASE_URL` and secrets `M8_PRODUCTION_SHOTSTACK_API_KEY`, `M8_PRODUCTION_R2_ACCESS_KEY_ID`, and `M8_PRODUCTION_R2_SECRET_ACCESS_KEY`.
- Dispatch **CoreSignal M7 — Daily editorial pipeline** on `main` with both `confirm_run` and `generate_briefings` enabled. It attempts a video for each article in that day's edition before the static export. Video failures leave the article eligible for deployment. Check the briefing step for coverage and failures.

**Product outcome:** Each of the five articles in a daily edition can have its own animated explainer, no longer than 30 seconds. The video should make the article's central idea understandable through motion graphics rather than simply reading or paraphrasing the article.

**Visual format**
- Motion graphics built from reusable elements such as boxes, nodes, arrows, icons, labels, counters and highlights.
- A consistent CoreSignal visual identity across all five videos.
- Short scenes that explain the development, how it works and why it matters.
- No talking-avatar format or AI-generated cinematic footage is required for the initial MVP.

**Proposed architecture**
1. After an article passes editorial validation, an LLM produces a structured storyboard: scenes, timings, on-screen text, visual elements and transitions. This is a text/JSON generation request, not a request for OpenAI to generate the MP4.
2. Submit the storyboard to a programmatic video-rendering provider. Evaluate a hosted rendering API such as Shotstack first; keep a self-managed renderer such as Remotion/FFmpeg as a later option if provider cost, control or dependency becomes unacceptable.
3. The renderer returns the MP4. Store the video bytes in Cloudflare R2 and store a separate video metadata record linked to the article (article ID, object key, status, duration, created time and expiry). Store the object key, not a short-lived signed URL; generate the delivery URL when serving the article.
4. Apply a 60-day TTL to each video; automatically delete the object when it expires.
5. Keep video availability separate from article availability. If a video is expired, missing or fails to load, omit or remove the player cleanly so the article remains readable and no broken-player UI or visible media error is shown.
6. Generate videos asynchronously; video generation must never block or delay publication of the daily edition.

**Rendering cost assumptions — planning estimate, verify before purchase**
- The pricing discussed for Shotstack pay-as-you-go was approximately USD $10 for 50 minutes of rendering, equivalent to an indicative $0.10 for a 30-second render, assuming linear credit consumption and a straightforward render.
- At one 30-second video per day for 30 days: 15 total rendering minutes and approximately $3 of rendering consumption.
- A $10 pack would be an upfront purchase, not a $3 monthly subscription; unused balance was described as valid for 12 months. Confirm current provider terms, credit rules, tax and actual render consumption before enabling paid rendering.
- These estimates cover rendering only. OpenAI storyboard usage, Cloudflare storage/delivery and any other infrastructure are separate.
- Video rendering is not part of the OpenAI AI-token budget. Track it as a separate operating expense and ensure the overall €50/month validation ceiling is reviewed before paid rollout.
- Treat free credits/allowances as a one-time trial unless the provider's current terms explicitly say otherwise.

**MVP scope**
- Build one end-to-end vertical slice using one real, validated article.
- Produce one explainer of 30 seconds or less.
- Start with predefined animation components; do not build a general-purpose video platform.
- Use the provider's free/test allowance first, if currently available, and avoid enabling paid usage until actual credit consumption and output quality are measured.
- Evaluate visual clarity, factual accuracy, rendering reliability, provider dependency, data handling and per-video cost before scaling to all five articles.

**Acceptance criteria**
- The video is no longer than 30 seconds and communicates the article's central idea accurately.
- The storyboard and rendered asset are associated with the correct article.
- A failed or delayed video does not prevent the article or daily edition from being published.
- Each video has a 60-day TTL and is automatically deleted after expiry.
- Expired or missing media is not presented as a broken player: the article page gracefully omits/removes the video component without a visible playback error.
- The renderer produces consistent CoreSignal styling and can be tested independently from LLM storyboard generation.
- The article page streams the MP4 from object storage/CDN rather than embedding video bytes in the database or application bundle.

## Deferred

GCP/Cloud SQL/Cloud Run provisioning, Temporal Cloud, always-on workers, distributed tracing, multi-region/high-availability infrastructure, paid backups, accounts, comments, subscriptions, personalisation and vector search.

## Working agreement

Use short-lived branches from current `main`, focused PRs, green CI before merge, and update this roadmap when milestone status changes. GitHub is the source of truth for implementation and CI; provider consoles are the source of truth for live deployment.