import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="site-footer site-shell">
      <span>
        © {new Date().getFullYear()} CoreSignal · Engineering signal. Zero
        noise.
      </span>
      <nav aria-label="Footer navigation" className="site-footer-links">
        <Link href="/about/">Editorial policy</Link>
        <Link href="/archive/">Archive</Link>
        <Link href="/feed.xml">RSS</Link>
      </nav>
    </footer>
  );
}
