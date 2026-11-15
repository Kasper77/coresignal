import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-xs uppercase text-blue-300">404 · Signal not found</p>
      <h1 className="mt-4 text-4xl font-semibold">
        This page is not in the edition.
      </h1>
      <p className="mt-5 text-slate-400">
        Sorry, this page could not be found.
      </p>
      <Link href="/">Back to CoreSignal</Link>
    </main>
  );
}
