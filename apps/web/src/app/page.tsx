import Link from 'next/link';
import SiteFooter from '../components/site-footer';
import SiteHeader from '../components/site-header';
import EditorialFeed, { type FeedEntry } from '../components/editorial-feed';
import { editorialTagLabels } from '@coresignal/domain';
import {
  getLatestEdition,
  getStandaloneArticles,
  getWeeklyEditions,
} from '../lib/publication';

export const dynamic = 'force-dynamic';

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
  const [edition, standalone, weekly] = await Promise.all([
    getLatestEdition(),
    getStandaloneArticles(3),
    getWeeklyEditions(),
  ]);
  const entries: FeedEntry[] = [
    ...(edition?.articles ?? []).map((article) => ({
      href: '/articles/' + article.id + '/',
      title: article.headline,
      tag: 'daily-engineering' as const,
      categories: [article.category],
      date: article.editionDate.toISOString().slice(0, 10),
    })),
    ...weekly
      .slice(0, 12)
      .map((e) => ({
        href: '/briefings/' + e.editorialTag + '/' + e.editionDate + '/',
        title:
          editorialTagLabels[e.editorialTag] +
          ' · Week ending ' +
          e.editionDate,
        tag: e.editorialTag,
        categories: [...new Set(e.items.map((i) => i.category))],
        date: e.editionDate,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const lead = edition?.articles[0];
  const supportingArticles = edition?.articles.slice(1) ?? [];
  const categories = [
    ...new Set(
      edition?.articles.map((article) => formatCategory(article.category)) ??
        [],
    ),
  ];

  return (
    <>
      <SiteHeader current="latest" />
      <main className="site-shell">
        <section className="home-intro">
          <div>
            <p className="eyebrow">A daily journal for modern engineering</p>
            <h1 className="home-title editorial-serif">
              Engineering signal.
              <br />
              <em>Zero noise.</em>
            </h1>
            <p className="home-deck">
              A small, source-backed selection of ideas worth your attention.
              For the people who design systems, solve hard problems and keep
              software running.
            </p>
          </div>
          <aside className="home-manifesto">
            <strong>Fewer stories. Better questions.</strong>
            <p>
              We look for technical depth, practical value and ideas that change
              how engineers think — not another feed to keep up with.
            </p>
          </aside>
        </section>

        <section aria-labelledby="latest-edition" className="edition-section">
          <div className="edition-heading">
            <div>
              <p className="eyebrow">The daily signal</p>
              <h2 id="latest-edition">Latest edition</h2>
            </div>
            {edition ? (
              <p className="edition-date">
                {formatEditionDate(edition.editionDate)} ·{' '}
                {edition.articles.length}{' '}
                {edition.articles.length === 1 ? 'story' : 'stories'}
              </p>
            ) : null}
          </div>

          {lead ? (
            <>
              <div className="edition-grid">
                <article className="lead-story">
                  <div className="story-meta">
                    <span className="story-category">
                      {formatCategory(lead.category)}
                    </span>
                    <span aria-hidden="true">/</span>
                    <span>{lead.readingTimeMinutes} min read</span>
                    <span aria-hidden="true">/</span>
                    <span>Lead story</span>
                  </div>
                  <h3>
                    <Link href={'/articles/' + lead.id + '/'}>
                      {lead.headline}
                    </Link>
                  </h3>
                  <p className="lead-story-summary">{lead.bigIdea}</p>
                  <p className="lead-story-context">{lead.whyItMatters}</p>
                  <div className="story-source-line">
                    <span>Source: {lead.originalSource.publisher}</span>
                    <Link
                      href={'/articles/' + lead.id + '/'}
                      className="editorial-link"
                    >
                      Read the story <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>

                <aside className="edition-index">
                  <p className="eyebrow">Inside this edition</p>
                  {supportingArticles.length > 0 ? (
                    <ol className="edition-index-list">
                      {supportingArticles.map((article, index) => (
                        <li key={article.id}>
                          <span className="index-number">
                            0{index + 2} / {article.readingTimeMinutes} MIN
                          </span>
                          <Link
                            href={'/articles/' + article.id + '/'}
                            className="index-title"
                          >
                            {article.headline}
                          </Link>
                          <span className="index-category">
                            {formatCategory(article.category)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="page-deck">
                      One strong idea is better than a longer edition padded
                      with filler.
                    </p>
                  )}
                </aside>
              </div>

              {categories.length > 0 ? (
                <div
                  className="topic-strip"
                  aria-label="Topics in this edition"
                >
                  {categories.map((category) => (
                    <span className="topic-chip" key={category}>
                      {category}
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-edition">
              <h3>The next edition is being prepared.</h3>
              <p>
                CoreSignal publishes only articles that pass its editorial
                quality checks. There is no filler when nothing is ready.
              </p>
            </div>
          )}
        </section>

        <EditorialFeed entries={entries} />

        {standalone.length ? (
          <section
            className="edition-section"
            aria-labelledby="standalone-stories"
          >
            <div className="edition-heading">
              <h2 id="standalone-stories">Standalone articles</h2>
              <Link href="/standalone/" className="editorial-link">
                Browse standalone articles →
              </Link>
            </div>
            <ul className="edition-index-list">
              {standalone.map((article) => (
                <li key={article.id}>
                  <Link
                    href={'/articles/' + article.id + '/'}
                    className="index-title"
                  >
                    {article.headline}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="about-grid" aria-label="About the publication">
          <div className="about-copy">
            <p className="eyebrow">A publication, not another feed</p>
            <h2>Make room for the ideas that stay with you.</h2>
            <p>
              Every edition is intentionally small. We prioritise technical
              substance, a clear explanation of why an idea matters, and
              practical takeaways you can bring back to your team.
            </p>
            <Link href="/about/" className="editorial-link">
              How we work <span aria-hidden="true">→</span>
            </Link>
          </div>
          <aside className="about-note">
            <span className="eyebrow">Our principle</span>
            <p>Selection is the product. Volume is not the goal.</p>
          </aside>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
