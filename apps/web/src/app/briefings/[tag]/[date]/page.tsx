import Link from 'next/link';
import { notFound } from 'next/navigation';
import { editorialTagLabels } from '@coresignal/domain';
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
  if (!edition) notFound();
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
          reading recommendations.
        </p>
        {tag === 'mit-tech-review' && (
          <p>
            MIT Technology Review is credited for the linked reading. Context is
            independently sourced, not a reproduction or summary of its article.
          </p>
        )}
        <ol className="insight-list">
          {edition.items.map((item) => (
            <li key={item.sourceUrl}>
              <div>
                <p className="eyebrow">
                  {item.category.replaceAll('-', ' ')} · {item.sourceDate}
                </p>
                <h2>{item.headline}</h2>
                <p>{item.summary}</p>
                <p>
                  <strong>Why it matters:</strong> {item.takeaway}
                </p>
                <p>
                  <a href={item.sourceUrl} rel="noreferrer">
                    {item.title}
                  </a>
                </p>
                <p>
                  <a href={item.evidenceUrl} rel="noreferrer">
                    Independent primary evidence
                  </a>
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
        <Link href={'/briefings/' + tag + '/'}>Browse past editions →</Link>
      </main>
      <SiteFooter />
    </>
  );
}
