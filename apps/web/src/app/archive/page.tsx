import Link from 'next/link';
import { getEditionDates } from '../../lib/publication';

export const dynamic = 'force-dynamic';

function formatEditionDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

export default async function ArchivePage() {
  const dates = await getEditionDates();

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-8 md:px-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          CoreSignal<span className="text-blue-300">.</span>
        </Link>
        <Link
          href="/"
          className="text-sm text-slate-300 transition hover:text-white"
        >
          Latest edition
        </Link>
      </header>

      <section className="py-14 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
          The back catalogue
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">
          Edition archive
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-slate-400">
          Every published edition, in one place. Each edition contains only
          articles that passed CoreSignal&apos;s editorial checks.
        </p>

        {dates.length > 0 ? (
          <div className="mt-10 divide-y divide-white/10 border-y border-white/10">
            {dates.map((date) => {
              const dateValue = date.toISOString().slice(0, 10);
              return (
                <Link
                  key={dateValue}
                  href={'/editions/' + dateValue}
                  className="flex items-center justify-between gap-4 py-5 transition hover:text-blue-200"
                >
                  <span className="font-medium">{formatEditionDate(date)}</span>
                  <span className="text-sm text-slate-500">
                    View edition →
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-sm leading-6 text-slate-400">
            No editions have been published yet. The archive will appear here
            after the first daily edition is released.
          </div>
        )}
      </section>
    </main>
  );
}
