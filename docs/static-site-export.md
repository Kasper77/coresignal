# M7 static publication website

## Purpose

M7 serves the public publication as a static export on Cloudflare Pages. The database is read during the site build; readers receive prebuilt HTML and assets and do not need a running Next.js server or a live database connection for page requests.

This is a temporary validation-deployment choice to keep recurring cost within the agreed EUR 50/month ceiling. It is not a permanent move to static-only architecture.

## Preserve the dynamic M6 web application

- `apps/web` remains the existing dynamic Next.js application and retains its standalone output and request-time database access for the future M6 Cloud Run path.
- `apps/web-static` is the M7 static-export target. It reuses the current public page components and publication query functions from `apps/web/src`; it does not introduce a second editorial/business-logic implementation.
- The static app imports the default page components, not their route-segment configuration. Its own dynamic article and edition route wrappers explicitly generate every path at build time using `generateStaticParams` and set `dynamicParams = false`.
- The static app shares the existing web application's global stylesheet, so the editorial design can be maintained in one place.
- Keep database access, publication logic, editorial rules, and page presentation independent of the rendering mode. Do not move M7-only static assumptions into shared domain or database packages.

Next.js static export runs Server Components and build-time data access during `next build`. It cannot use request-time server features such as cookies, headers, request-dependent handlers or dynamic routes that are unknown at build time. M7 therefore builds article/edition paths from the current published database state. If a future product feature requires request-time content or dynamic server functionality, use the preserved `apps/web` server application for M6.

## Build

From the repository root, with a PostgreSQL database that has been migrated:

```bash
pnpm --filter @coresignal/web-static build
```

The static files are written to `apps/web-static/out`. The post-build smoke check verifies the homepage, archive, About page, RSS, robots and sitemap artifacts. In CI and production builds that require published content, it also verifies generated article/edition pages, their sitemap/feed entries and that the database connection string is absent from the static output.

In CI, a single temporary published article and edition are inserted into the disposable PostgreSQL service after tests. This exercises the generated article and edition routes without adding sample content to any hosted database. A real deployment reads published content from Supabase and should set:

- `DATABASE_URL` — hosted Supabase connection string, available to the build only.
- `NEXT_PUBLIC_SITE_URL` — canonical public site origin, for example the actual Cloudflare Pages custom domain.
- `CORESIGNAL_REQUIRE_SITE_URL=true` — fail the build rather than emit placeholder/local canonical URLs.
- `CORESIGNAL_REQUIRE_PUBLISHED_EDITION=true` — fail the build unless at least one published article exists.

The prebuild check prevents a successful-but-empty edition from replacing the last known-good public site. The static export includes:

- Homepage and published article routes.
- Dated edition routes and archive.
- Custom not-found page.
- `sitemap.xml`, `robots.txt` and `feed.xml` (RSS 2.0).

The article and edition route lists are discovered from published PostgreSQL records when the build runs. New pages become visible only after the next successful static build and deployment.

## Operational boundary

- This change does not create a Supabase project, configure a Cloudflare Pages project, set GitHub secrets/variables, configure a domain, or deploy anything.
- Do not put the Supabase connection string in static assets or a client-side environment variable. It is only used by the build process.
- Do not upload `.env`, build logs containing secrets, or the database connection string to Cloudflare Pages.
- Deploy only after the entire build succeeds. Never delete or overwrite the last known-good static deployment when a build fails.
- Cloudflare deployment automation still requires an approved Pages project name, account ID, API token secret, and public site URL.
- Re-check current Cloudflare Pages limits and supported Next.js static export behaviour at implementation/deployment time.

## Validation

CI verifies that the static app compiles and exports successfully against its PostgreSQL service, including the generated article and edition routes. A deployment build additionally uses the real hosted database and enforces the non-empty published-edition and canonical-site-URL checks.
