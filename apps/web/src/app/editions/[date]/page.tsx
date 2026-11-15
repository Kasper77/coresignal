import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteFooter from '../../../components/site-footer';
import SiteHeader from '../../../components/site-header';
import { getEdition } from '../../../lib/publication';

export const dynamic = 'force-dynamic';

interface EditionPageProps {
  params: Promise<{ date: string }>;
}

function formatCategory(category: string): string {
  return category.replaceAll('-', ' ');
}

function formatEditionDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

export async function generateMetadata({
  params,
}: EditionPageProps): Promise<Metadata> {
  const { date } = await params;
  const edition = await getEdition(date);
  if (!edition) return { title: 'Edition not found' };

  return {
    title: `Edition · ${formatEditionDate(edition.editionDate)}`,
    description: `CoreSignal's engineering briefing for ${formatEditionDate(edition.editionDate)}.`,
    alternates: {
      canonical: `/editions/${date}/`,
    },
  };
}

export default async function EditionPage({ params }: EditionPageProps) {
  const { date } = await params;
  const edition = await getEdition(date);
  if (!edition) notFound();

  return (
    <>
      <SiteHeader />
      <main className="site-shell">
        <header className="page-intro">
          <p className="eyebrow">The daily engineering journal</p>
          <h1 className="page-title editorial-serif">
            {formatEditionDate(edition.editionDate)}
          </h1>
          <p className="page-deck">
            {edition.articles.length}{' '}
            {edition.articles.length === 1 ? 'story' : 'stories'} selected for
            substance, clarity and practical value.
          </p>
        </header>

        <section aria-label="Articles in this edition" className="edition-list">
          {edition.articles.map((article, index) => (
            <article key={article.id} className="edition-list-item">
              <span className="edition-list-number">0{index + 1}</span>
              <div>
                <p className="story-meta">
                  <span className="story-category">
                    {formatCategory(article.category)}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span>{article.readingTimeMinutes} min read</span>
                </p>
                <h2>
                  <Link
                    href={'/articles/' + article.id + '/'}
                    className="edition-list-title"
                  >
                    {article.headline}
                  </Link>
                </h2>
                <p className="edition-list-summary">{article.bigIdea}</p>
              </div>
              <span className="edition-list-meta eyebrow">
                {article.originalSource.publisher}
              </span>
            </article>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
