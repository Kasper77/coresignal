import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublishedArticle } from '../../../lib/publication';

export const dynamic = 'force-dynamic';

interface ArticlePageProps {
  params: Promise<{ id: string }>;
}

function formatCategory(category: string): string {
  return category.replaceAll('-', ' ');
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { id } = await params;
  const article = await getPublishedArticle(id);
  if (!article) notFound();

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-8 md:px-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          CoreSignal<span className="text-blue-300">.</span>
        </Link>
        <Link
          href="/archive"
          className="text-sm text-slate-300 transition hover:text-white"
        >
          Archive
        </Link>
      </header>

      <article className="py-14 md:py-20">
        <div className="mb-6 flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.15em] text-slate-500">
          <span className="text-blue-300">
            {formatCategory(article.category)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{article.readingTimeMinutes} min read</span>
          <span aria-hidden="true">·</span>
          <time dateTime={article.editionDate.toISOString()}>
            {new Intl.DateTimeFormat('en-IE', {
              dateStyle: 'long',
              timeZone: 'UTC',
            }).format(article.editionDate)}
          </time>
        </div>

        <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight md:text-6xl">
          {article.headline}
        </h1>

        <section className="mt-10 border-l-2 border-blue-300/70 pl-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
            The big idea
          </p>
          <p className="mt-3 text-xl leading-8 text-slate-200">
            {article.bigIdea}
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">
            Why it matters
          </h2>
          <p className="mt-4 text-base leading-8 text-slate-300">
            {article.whyItMatters}
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">
            Key insights
          </h2>
          <div className="mt-6 space-y-8">
            {article.keyInsights.map((item, index) => (
              <div key={index}>
                <h3 className="text-lg font-semibold text-slate-100">
                  {index + 1}. {item.insight}
                </h3>
                <p className="mt-2 text-base leading-7 text-slate-400">
                  {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">
            Practical takeaways
          </h2>
          <div className="mt-6 space-y-5">
            {article.practicalTakeaways.map((item, index) => (
              <div
                key={index}
                className="rounded-xl border border-white/10 bg-white/[0.025] p-5"
              >
                <h3 className="font-semibold text-slate-100">
                  {index + 1}. {item.action}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {item.rationale}
                </p>
              </div>
            ))}
          </div>
        </section>

        <aside className="mt-14 rounded-2xl border border-white/10 bg-white/[0.025] p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Original source
          </p>
          <h2 className="mt-3 text-lg font-semibold">
            {article.originalSource.title}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {article.originalSource.publisher}
            {article.originalSource.author
              ? ' · ' + article.originalSource.author
              : ''}
          </p>
          <a
            href={article.originalSource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex text-sm font-medium text-blue-300 transition hover:text-blue-200"
          >
            Read the original source{' '}
            <span className="ml-2" aria-hidden="true">
              ↗
            </span>
          </a>
        </aside>
      </article>

      <footer className="border-t border-white/10 py-6 text-sm text-slate-500">
        <Link href="/" className="transition hover:text-slate-300">
          ← Back to the latest edition
        </Link>
      </footer>
    </main>
  );
}
