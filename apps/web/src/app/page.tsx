import Link from 'next/link';
import { getLatestEdition } from '../lib/publication';

export const dynamic = 'force-dynamic';

const categories = [
  'Distributed Systems',
  'Cybersecurity',
  'Software Architecture',
];

function formatEditionDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

function formatCategory(category: string): string {
  return category.replaceAll('-', ' ');
}

export default async function HomePage() {
  const edition = await getLatestEdition();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 md:px-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          CoreSignal<span className="text-blue-300">.</span>
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-6">
          <span className="hidden text-xs uppercase tracking-[0.2em] text-slate-500 sm:inline">
            Daily engineering brief
          </span>
          <Link
            href="/archive"
            className="text-sm text-slate-300 transition hover:text-white"
          >
            Archive
          </Link>
        </nav>
      </header>

      <section className="flex flex-col py-20 md:py-24">
        <p className="mb-6 text-xs font-semibold uppercase tracking-[0.25em] text-blue-300">
          Engineering signal. Zero noise.
        </p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.08] tracking-tight md:text-7xl">
          The ideas that make
          <br className="hidden md:block" /> better engineers.
        </h1>
        <p className="mt-8 max-w-2xl text-lg leading-8 text-slate-400">
          A daily, carefully curated briefing on the engineering ideas worth
          your attention. Less noise, more signal — built for people who build
          and operate software.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          {categories.map((category) => (
            <span
              key={category}
              className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300"
            >
              {category}
            </span>
          ))}
        </div>
      </section>

      <section aria-labelledby="latest-edition" className="flex-1 pb-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
              The daily signal
            </p>
            <h2
              id="latest-edition"
              className="mt-2 text-2xl font-semibold tracking-tight"
            >
              Latest edition
            </h2>
          </div>
          {edition ? (
            <p className="text-sm text-slate-400">
              {formatEditionDate(edition.editionDate)} ·{' '}
              {edition.articles.length}{' '}
              {edition.articles.length === 1 ? 'article' : 'articles'}
            </p>
          ) : null}
        </div>

        {edition && edition.articles.length > 0 ? (
          <div className="grid gap-4">
            {edition.articles.map((article) => (
              <article
                key={article.id}
                className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 transition hover:border-white/20 hover:bg-white/[0.04] md:p-8"
              >
                <div className="mb-4 flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.15em] text-slate-500">
                  <span className="text-blue-300">
                    {formatCategory(article.category)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{article.readingTimeMinutes} min read</span>
                  <span aria-hidden="true">·</span>
                  <span>#{article.position}</span>
                </div>
                <h3 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
                  <Link
                    href={'/articles/' + article.id}
                    className="transition hover:text-blue-200"
                  >
                    {article.headline}
                  </Link>
                </h3>
                <p className="mt-4 max-w-4xl text-base leading-7 text-slate-300">
                  {article.bigIdea}
                </p>
                <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-400">
                  {article.whyItMatters}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm">
                  <span className="text-slate-500">
                    Source: {article.originalSource.publisher}
                  </span>
                  <Link
                    href={'/articles/' + article.id}
                    className="font-medium text-blue-300 transition hover:text-blue-200"
                  >
                    Read article <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
            <h3 className="text-lg font-medium">
              The next edition is being prepared.
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-400">
              CoreSignal publishes only articles that pass its editorial quality
              checks. There is no filler when nothing is ready.
            </p>
          </div>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-6 text-sm text-slate-500">
        <span>
          © {new Date().getFullYear()} CoreSignal. Independent engineering
          curation.
        </span>
        <Link href="/archive" className="transition hover:text-slate-300">
          Browse editions
        </Link>
      </footer>
    </main>
  );
}
