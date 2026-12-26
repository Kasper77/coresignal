import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  editorialTagLabels,
  weeklyEditorialTags,
  type WeeklyEditorialTag,
} from '@coresignal/domain';
import SiteHeader from '../../../../components/site-header';
import SiteFooter from '../../../../components/site-footer';
import { getWeeklyEditions } from '../../../../lib/publication';

export default async function WeeklyEditionPage({
  params,
}: {
  params: Promise<{ tag: string; date: string }>;
}) {
  const { tag, date } = await params;
  const edition = (await getWeeklyEditions()).find(
    (x) => x.editorialTag === tag && x.editionDate === date,
  );
  if (
    !edition &&
    date === 'pending' &&
    weeklyEditorialTags.includes(tag as WeeklyEditorialTag)
  ) {
    return (
      <>
        <SiteHeader />
        <main className="site-shell">
          <h1>Edition not yet published</h1>
          <p>
            <Link href={'/briefings/' + tag + '/'}>
              Browse published editions
            </Link>
          </p>
        </main>
        <SiteFooter />
      </>
    );
  }
  if (!edition) notFound();
  const frontier = tag === 'ai-frontier';
  const displayDate = new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));
  const recentCutoff = new Date(
    new Date(date + 'T00:00:00Z').getTime() - 7 * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  return (
    <>
      <SiteHeader />
      <main className="site-shell weekly-edition">
        <header className="page-intro">
          <p className="eyebrow">
            <Link href={'/briefings/' + tag + '/'}>
              {editorialTagLabels[edition.editorialTag]}
            </Link>
            {' · Weekly briefing'}
          </p>
          <h1 className="page-title editorial-serif">{displayDate}</h1>
          <p className="page-deck">
            {edition.items.length}{' '}
            {edition.items.length === 1 ? 'story' : 'stories'} independently
            reviewed. Published{' '}
            <time dateTime={edition.publishedAt.toISOString()}>
              {edition.publishedAt.toISOString().slice(0, 10)}
            </time>
            .
          </p>
          {!frontier && (
            <p className="weekly-edition-note">
              MIT Technology Review is credited for the linked reading. Context
              is independently sourced, not a reproduction or summary of its
              article.
            </p>
          )}
          {frontier && (
            <details className="weekly-executive-summary">
              <summary>Executive summary</summary>
              <ul>
                {edition.items.map((item) => (
                  <li key={item.sourceUrl}>{item.headline}</li>
                ))}
              </ul>
            </details>
          )}
        </header>
        <section
          aria-label="Stories in this weekly edition"
          className="edition-list weekly-edition-list"
        >
          {edition.items.map((item, index) => (
            <article key={item.sourceUrl} className="edition-list-item">
              <span className="edition-list-number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="weekly-insight-content">
                <p className="story-meta">
                  <span className="story-category">
                    {item.category.replaceAll('-', ' ')}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span>{item.sourceDate}</span>
                  {!frontier && item.sourceDate < recentCutoff && (
                    <span>Earlier reading (14-day fallback)</span>
                  )}
                </p>
                <h2 className="edition-list-title">{item.headline}</h2>
                <p className="edition-list-summary">{item.summary}</p>
                <p className="weekly-original">
                  <a
                    className="editorial-link weekly-source-link"
                    href={item.sourceUrl}
                    rel="noreferrer"
                    aria-label={
                      (frontier
                        ? 'Read original source: '
                        : 'Read original MIT Technology Review article: ') +
                      item.title
                    }
                  >
                    {frontier
                      ? 'Read original source'
                      : 'Read original MIT Technology Review article'}{' '}
                    <span aria-hidden="true">↗</span>
                  </a>
                  <span className="weekly-source-credit">
                    {item.title} ·{' '}
                    {frontier
                      ? new URL(item.sourceUrl).hostname
                      : 'MIT Technology Review'}
                  </span>
                </p>
                <p className="edition-list-summary">
                  <strong>Why it matters:</strong> {item.takeaway}
                </p>
                <p className="weekly-evidence">
                  <strong>Supporting evidence:</strong>{' '}
                  {item.evidenceUrl === item.sourceUrl ? (
                    <span>
                      {item.evidenceTitle ?? 'Original source'}
                      {' (original source linked above)'}
                    </span>
                  ) : (
                    <a
                      className="editorial-link weekly-source-link"
                      href={item.evidenceUrl}
                      rel="noreferrer"
                    >
                      {item.evidenceTitle ?? 'Independent primary evidence'}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  )}{' '}
                  · {new URL(item.evidenceUrl).hostname}
                  {!!item.evidenceAuthors?.length &&
                    ' · ' + item.evidenceAuthors.join(', ')}
                </p>
                <p className="weekly-evidence">
                  <small>
                    Evidence scope: the cited source. This does not imply
                    independent replication or applicability beyond its reported
                    conditions.
                  </small>
                </p>
                {item.existingArticleId && (
                  <p className="weekly-evidence">
                    <Link
                      className="editorial-link weekly-source-link"
                      href={'/articles/' + item.existingArticleId + '/'}
                    >
                      Related CoreSignal article
                    </Link>
                  </p>
                )}
              </div>
            </article>
          ))}
        </section>
        {frontier && (
          <section className="article-section weekly-endnotes">
            <h2>What to watch next</h2>
            <ul>
              {edition.items
                .filter((i) => i.nextStep)
                .map((item) => (
                  <li key={item.sourceUrl}>{item.nextStep}</li>
                ))}
            </ul>
            <h2>Recommended reading</h2>
            <ol>
              {edition.items.slice(0, 3).map((item) => (
                <li key={item.sourceUrl}>
                  <a
                    className="editorial-link weekly-source-link"
                    href={item.sourceUrl}
                    rel="noreferrer"
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}
        <p className="weekly-archive-link">
          <Link
            className="editorial-link weekly-source-link"
            href={'/briefings/' + tag + '/'}
          >
            Browse past editions →
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
