import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-6 py-16 md:px-10">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
        404 · Signal not found
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight md:text-5xl">
        This page is not in the edition.
      </h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-slate-400">
        The page may have moved, or the article may no longer be published.
        Head back to the latest engineering signal.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex w-fit font-medium text-blue-300 transition hover:text-blue-200"
      >
        Back to CoreSignal →
      </Link>
    </main>
  );
}
