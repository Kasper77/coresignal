import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '../../components/site-footer';
import SiteHeader from '../../components/site-header';
import { getEditionDates } from '../../lib/publication';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Edition archive',
  description: 'Browse every published CoreSignal engineering edition.',
};

function formatEditionDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat('en-IE', {
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
}

export default async function ArchivePage() {
  const dates = await getEditionDates();
  const editionsByYear = new Map<string, Date[]>();

  for (const date of dates) {
    const year = String(date.getUTCFullYear());
    const yearDates = editionsByYear.get(year) ?? [];
    yearDates.push(date);
    editionsByYear.set(year, yearDates);
  }

  const years = [...editionsByYear.entries()];

  return (
    <>
      <SiteHeader current="archive" />
      <main className="site-shell">
        <header className="page-intro">
          <p className="eyebrow">The back catalogue</p>
          <h1 className="page-title editorial-serif">The archive.</h1>
          <p className="page-deck">
            Every published edition, collected in one place. Each date opens the
            complete selection for that day.
          </p>
        </header>

        {years.length > 0 ? (
          years.map(([year, yearDates]) => {
            const groupedByMonth = new Map<string, Date[]>();
            for (const date of yearDates) {
              const month = formatMonth(date);
              const monthDates = groupedByMonth.get(month) ?? [];
              monthDates.push(date);
              groupedByMonth.set(month, monthDates);
            }

            return (
              <section className="archive-year" key={year}>
                <h2>{year}</h2>
                {[...groupedByMonth.entries()].map(([month, monthDates]) => (
                  <div className="archive-month" key={month}>
                    <span className="archive-month-label">{month}</span>
                    <div>
                      {monthDates.map((date) => {
                        const dateValue = date.toISOString().slice(0, 10);
                        return (
                          <Link
                            href={'/editions/' + dateValue + '/'}
                            key={dateValue}
                            className="archive-date-link"
                          >
                            {formatEditionDate(date)}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            );
          })
        ) : (
          <div className="empty-edition">
            <h2 className="editorial-serif">The archive starts here.</h2>
            <p>
              No editions have been published yet. Once the first edition is
              released, it will appear here.
            </p>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
