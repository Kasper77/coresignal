# Weekly editorial publication

The two series use a common workflow dispatch, evidence extraction, existing
metered generation and separate validation model, PostgreSQL and static export.
The existing daily trigger and cap are unchanged. The discovery caller submits
at most five candidates with title, URL, source date, category and independently
permitted primary evidence URL. No paywalled or MIT Technology Review article
text is fetched. MIT links are reading recommendations with independently sourced
engineering context. A rights-confirmed flag is mandatory; the caller must check
rights and bibliographic facts before dispatch.

Friday 18:00 Dublin MIT, 19:00 Dublin AI Frontier. The approved watchlist is
versioned in the worker. Use the existing scheduled discovery jobs as caller
until lawful native discovery is supported; do not enable a second weekly trigger.
The weekly workflow is bounded to 30 minutes and uses the existing global
publication queue; manual static deployments use that same group. Weekly spend
is capped at EUR 5/month and combined spending at EUR 28/month for weekly
reservations, leaving EUR 7 for daily; daily budget remains EUR 35.

Apply migration via the existing migration workflow after review. Dispatch
weekly-editorial.yml on main, date Friday ISO date, rights_confirmed true,
publish false for preview (metered but no edition saved), true for publication.
A second run for the same tag and date skips generation and redeploys committed
edition. Source evidence is discarded, and no secret or raw text is uploaded.
Only report completion after the canonical public dated URL serves successfully.
