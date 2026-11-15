import Link from 'next/link';
import SiteFooter from '../../../web/src/components/site-footer';
import SiteHeader from '../../../web/src/components/site-header';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="site-shell not-found">
        <p className="eyebrow">404 / Signal not found</p>
        <h1>This page is not in the edition.</h1>
        <p>
          The page may have moved, or the article may no longer be published.
          Head back to the latest engineering signal.
        </p>
        <Link href="/" className="editorial-link">
          Back to CoreSignal <span aria-hidden="true">→</span>
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
