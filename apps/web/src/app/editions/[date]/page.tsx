import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEdition } from '../../../lib/publication';

export const dynamic = 'force-dynamic';

interface EditionPageProps {
  params: Promise<{ date: string }>;
}

function formatCategory(category: string): string {
  return category.replaceAll('-', ' ');
}

export default async function EditionPage({ params }: EditionPageProps) {
  const { date } = await params;
  const edition = await getEdition(date);
  if (!edition) notFound();

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-8 md:px-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          CoreSignal<span className="text-blue-300">.</span>
        </Link>
        <Link
          href="/archive"
          className="text-sm text-slate-300 transition hover:text-white"
        >
          All editions
        </Link>
      </header>

      <section className="py-14 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
          Daily engineering brief
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">
          {new Intl.DateTimeFormat('en-IE', {
            dateStyle: 'long',
            timeZone: 'UTC',
          }).format(edition.editionDate)}
        </h1>
        <p className="mt-4 text-sm text-slate-400">
          {edition.articles.length}{' '}
          {edition.articles.length === 1 ? 'article' : 'articles'} selected for
          quality, not volume.
        </p>

        <div className="mt-10 grid gap-4">
          {edition.articles.map((article) => (
            <article
              key={article.id}
              className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 md:p-8"
            >
              <p className="text-xs uppercase tracking-[0.15em] text-blue-300">
                {formatCategory(article.category)} ·{' '}
                {article.readingTimeMinutes} min read
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
                <Link
                  href={'/articles/' + article.id}
                  className="transition hover:text-blue-200"
                >
                  {article.headline}
                </Link>
              </h2>
              <p className="mt-4 max-w-4xl leading-7 text-slate-300">
                {article.bigIdea}
              </p>
              <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-400">
                {article.whyItMatters}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
