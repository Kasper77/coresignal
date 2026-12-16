import type { Metadata } from 'next';
import Link from 'next/link';
import SiteHeader from '../../components/site-header';
import SiteFooter from '../../components/site-footer';
import { getStandaloneArticles } from '../../lib/publication';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Standalone articles',
  description: 'Source-backed CoreSignal articles outside the daily edition.',
};

export default async function StandalonePage() {
  const articles = await getStandaloneArticles();

  return (
    <>
      <SiteHeader />
      <main className="site-shell">
        <section className="edition-section">
          <h1 className="article-title">Standalone articles</h1>
          <p className="page-deck">
            Selected articles and papers outside the daily edition.
          </p>
          {articles.length ? (
            <ol className="edition-index-list">
              {articles.map((article) => (
                <li key={article.id}>
                  <Link
                    className="index-title"
                    href={'/articles/' + article.id + '/'}
                  >
                    {article.headline}
                  </Link>
                  <p>{article.bigIdea}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p>No standalone articles yet.</p>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
