import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  editorialTagLabels,
  weeklyEditorialTags,
  type WeeklyEditorialTag,
} from '@coresignal/domain';
import SiteHeader from '../../../components/site-header';
import SiteFooter from '../../../components/site-footer';
import { getWeeklyEditions } from '../../../lib/publication';

export default async function WeeklyPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  if (!weeklyEditorialTags.includes(tag as WeeklyEditorialTag)) notFound();
  const editions = (await getWeeklyEditions()).filter(
    (x) => x.editorialTag === tag,
  );
  return (
    <>
      <SiteHeader />
      <main className="site-shell">
        <header className="page-intro">
          <p className="eyebrow">Weekly editorial series</p>
          <h1 className="page-title editorial-serif">
            {editorialTagLabels[tag as WeeklyEditorialTag]}
          </h1>
        </header>
        {tag === 'mit-tech-review' && (
          <p>
            Independent reading recommendations linking to MIT Technology
            Review. Engineering context is based on separate primary sources.
            Not affiliated with MIT Technology Review.
          </p>
        )}
        {editions.length ? (
          <ul className="edition-index-list">
            {editions.map((e) => (
              <li key={e.editionDate}>
                <Link href={'/briefings/' + tag + '/' + e.editionDate + '/'}>
                  {e.editionDate} · {e.items.length} stories
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>No editions published yet.</p>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
