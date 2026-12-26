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
  const recentCutoff = new Date(
    new Date(date + 'T00:00:00Z').getTime() - 7 * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  return (
    <>
      <SiteHeader />
      <main className="article-shell">
        <p className="eyebrow">
          <Link href={'/briefings/' + tag + '/'}>
            {editorialTagLabels[edition.editorialTag]}
          </Link>
        </p>
        <h1 className="article-title">
          {editorialTagLabels[edition.editorialTag]} · {date}
        </h1>
        <p>
          Week ending {date}. {edition.items.length} independently reviewed
          reading recommendations. Published{' '}
          <time dateTime={edition.publishedAt.toISOString()}>
            {edition.publishedAt.toISOString().slice(0, 10)}
          </time>
          .
        </p>
        {tag === 'mit-tech-review' && (
          <p>
            MIT Technology Review is credited for the linked reading. Context is
            independently sourced, not a reproduction or summary of its article.
          </p>
        )}
        {frontier && (
          <section className="article-section">
            <h2>Executive summary</h2>
            <ul>
              {edition.items.map((item) => (
                <li key={item.sourceUrl}>{item.headline}</li>
              ))}
            </ul>
          </section>
        )}
        <ol className="insight-list weekly-insight-list">
          {edition.items.map((item, index) => (
            <li key={item.sourceUrl}>
              <span className="insight-index" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="weekly-insight-content">
                <p className="eyebrow">
                  {item.category.replaceAll('-', ' ')} · {item.sourceDate}
                  {!frontier &&
                    item.sourceDate < recentCutoff &&
                    ' · Earlier reading (14-day fallback)'}
                </p>
                <h2>{item.headline}</h2>
                <p>{item.summary}</p>
                <p>
                  <strong>Why it matters:</strong> {item.takeaway}
                </p>
                <p>
                  <a href={item.sourceUrl} rel="noreferrer">
                    {item.title}
                  </a>{' '}
                  ·{' '}
                  {frontier
                    ? new URL(item.sourceUrl).hostname
                    : 'MIT Technology Review'}
                </p>
                <p>
                  <a href={item.evidenceUrl} rel="noreferrer">
                    {item.evidenceTitle ?? 'Independent primary evidence'}
                  </a>{' '}
                  · {new URL(item.evidenceUrl).hostname}
                  {!!item.evidenceAuthors?.length &&
                    ' · ' + item.evidenceAuthors.join(', ')}
                </p>
                <p>
                  <small>
                    Evidence scope: the cited source. This does not imply
                    independent replication or applicability beyond its reported
                    conditions.
                  </small>
                </p>
                {item.existingArticleId && (
                  <p>
                    <Link href={'/articles/' + item.existingArticleId + '/'}>
                      Related CoreSignal article
                    </Link>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        {frontier && (
          <section className="article-section">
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
                  <a href={item.sourceUrl} rel="noreferrer">
                    {item.title}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}
        <Link href={'/briefings/' + tag + '/'}>Browse past editions →</Link>
      </main>
      <SiteFooter />
    </>
  );
}
