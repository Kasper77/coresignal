import Link from 'next/link';
import ThemeToggle from './theme-toggle';

interface SiteHeaderProps {
  current?: 'latest' | 'archive' | 'about';
}

export default function SiteHeader({ current }: SiteHeaderProps) {
  return (
    <header className="site-header site-shell">
      <div className="site-header-main">
        <Link href="/" className="site-brand" aria-label="CoreSignal home">
          CORE SIGNAL<span aria-hidden="true">.</span>
        </Link>
        <nav aria-label="Main navigation" className="site-nav">
          <Link
            href="/"
            aria-current={current === 'latest' ? 'page' : undefined}
          >
            Latest
          </Link>
          <Link
            href="/archive/"
            aria-current={current === 'archive' ? 'page' : undefined}
          >
            Archive
          </Link>
          <Link
            href="/about/"
            aria-current={current === 'about' ? 'page' : undefined}
          >
            About
          </Link>
          <Link href="/feed.xml">RSS</Link>
          <ThemeToggle />
        </nav>
      </div>
      <div className="site-header-note">
        <span>Independent engineering intelligence</span>
        <span>For people who build and operate software</span>
      </div>
    </header>
  );
}
