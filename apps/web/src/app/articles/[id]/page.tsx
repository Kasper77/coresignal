import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteFooter from '../../../components/site-footer';
import SiteHeader from '../../../components/site-header';
import { getPublishedArticle } from '../../../lib/publication';

export const dynamic = 'force-dynamic';

interface ArticlePageProps {
  params: Promise<{ id: string }>;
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
}: ArticlePageProps): Promise<Metadata> {
  const { id } = await params;
  const article = await getPublishedArticle(id);
  if (!article) return { title: 'Article not found' };

  return {
    title: article.headline,
    description: article.bigIdea,
    alternates: {
      canonical: `/articles/${article.id}/`,
    },
    openGraph: {
      type: 'article',
      title: article.headline,
      description: article.bigIdea,
      publishedTime: article.publishedAt.toISOString(),
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { id } = await params;
  const article = await getPublishedArticle(id);
  if (!article) notFound();

  return (
    <>
      <SiteHeader />
      <main className="article-shell">
        <nav aria-label="Breadcrumb" className="article-crumbs">
          <Link href="/">Home</Link>
          <span aria-hidden="true"> / </span>
          <Link
            href={
              '/editions/' +
              article.editionDate.toISOString().slice(0, 10) +
              '/'
            }
          >
            {formatEditionDate(article.editionDate)}
          </Link>
          <span aria-hidden="true"> / </span>
          <span>{formatCategory(article.category)}</span>
        </nav>

        <article>
          <header className="article-header">
            <div className="story-meta">
              <span className="story-category">
                {formatCategory(article.category)}
              </span>
              <span aria-hidden="true">/</span>
              <span>{article.readingTimeMinutes} min read</span>
              <span aria-hidden="true">/</span>
              <time dateTime={article.publishedAt.toISOString()}>
                Published {formatEditionDate(article.editionDate)}
              </time>
            </div>
            <h1 className="article-title">{article.headline}</h1>
          </header>

          <div className="article-body">
            {article.briefing ? (
              <section
                className="article-briefing"
                aria-label="Animated article briefing"
              >
                <div className="briefing-heading">
                  <span className="eyebrow">THE SIGNAL IN MOTION</span>
                  <span>{article.briefing.durationSeconds}s explainer</span>
                </div>
                <video
                  className="briefing-player"
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={`Animated explainer: ${article.headline}`}
                  src={article.briefing.playbackUrl}
                />
                <p className="briefing-caption">
                  A short visual explanation of the central idea.
                </p>
              </section>
            ) : null}
            <section className="article-big-idea">
              <p className="eyebrow">The big idea</p>
              <p>{article.bigIdea}</p>
            </section>

            <section className="article-section">
              <h2>Why it matters</h2>
              <p>{article.whyItMatters}</p>
            </section>

            <section className="article-section">
              <h2>Key insights</h2>
              <ol className="insight-list">
                {article.keyInsights.map((item, index) => (
                  <li key={index}>
                    <span className="insight-index">0{index + 1}</span>
                    <div>
                      <h3>{item.insight}</h3>
                      <p>{item.explanation}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="article-section">
              <h2>Practical takeaways</h2>
              <ol className="takeaway-list">
                {article.practicalTakeaways.map((item, index) => (
                  <li key={index}>
                    <span className="insight-index">0{index + 1}</span>
                    <div>
                      <h3>{item.action}</h3>
                      <p>{item.rationale}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <aside className="source-panel">
              <span className="eyebrow">Read the original</span>
              <h2>{article.originalSource.title}</h2>
              <p>
                {article.originalSource.publisher}
                {article.originalSource.author
                  ? ' · ' + article.originalSource.author
                  : ''}
              </p>
              <a
                href={article.originalSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="editorial-link"
              >
                Open original source <span aria-hidden="true">↗</span>
              </a>
            </aside>

            <div className="article-section">
              <Link
                href={
                  '/editions/' +
                  article.editionDate.toISOString().slice(0, 10) +
                  '/'
                }
                className="editorial-link"
              >
                ← Return to this edition
              </Link>
            </div>
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
