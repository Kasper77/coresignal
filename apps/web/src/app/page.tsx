const categories = [
  'Distributed Systems',
  'Cybersecurity',
  'Software Architecture',
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 md:px-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <a href="/" className="text-xl font-semibold tracking-tight">
          CoreSignal<span className="text-blue-300">.</span>
        </a>
        <span className="text-xs uppercase tracking-[0.2em] text-slate-500">
          Daily engineering brief
        </span>
      </header>

      <section className="flex flex-1 flex-col justify-center py-24">
        <p className="mb-6 text-xs font-semibold uppercase tracking-[0.25em] text-blue-300">
          Engineering signal. Zero noise.
        </p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.08] tracking-tight md:text-7xl">
          The ideas that make
          <br className="hidden md:block" /> better engineers.
        </h1>
        <p className="mt-8 max-w-2xl text-lg leading-8 text-slate-400">
          A daily, carefully curated briefing on the engineering ideas worth
          your attention. Less noise, more signal — built for people who build
          and operate software.
        </p>
        <div className="mt-12 flex flex-wrap gap-3">
          {categories.map((category) => (
            <span
              key={category}
              className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300"
            >
              {category}
            </span>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-6 text-sm text-slate-500">
        © {new Date().getFullYear()} CoreSignal. Independent engineering
        curation.
      </footer>
    </main>
  );
}
