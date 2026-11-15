import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '../../components/site-footer';
import SiteHeader from '../../components/site-header';

export const metadata: Metadata = {
  title: 'About and editorial policy',
  description:
    'How CoreSignal selects, creates and validates its daily engineering briefings.',
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader current="about" />
      <main className="site-shell">
        <header className="page-intro">
          <p className="eyebrow">Why CoreSignal exists</p>
          <h1 className="page-title editorial-serif">
            Less to read.
            <br />
            More to take away.
          </h1>
          <p className="page-deck">
            CoreSignal is an independent engineering publication built around
            one idea: the value is in choosing what deserves attention, then
            explaining it clearly.
          </p>
        </header>

        <div className="about-grid">
          <div className="about-copy">
            <h2>Selection over volume</h2>
            <p>
              Engineering produces more articles, announcements and opinions
              than any one person can follow. CoreSignal aims to reduce that
              stream to a small daily edition. Candidates are assessed for
              engineering relevance, practical applicability, novelty, technical
              depth and industry impact. An edition is never padded to reach a
              target count.
            </p>

            <h2>Source-grounded writing</h2>
            <p>
              Each article is based on information supplied by its original
              publisher. The publication preserves a direct link and source
              attribution so readers can inspect the original material and
              follow the evidence for themselves. CoreSignal does not present
              work produced by the original publisher as its own reporting.
            </p>

            <h2>Quality checks</h2>
            <p>
              Drafts follow a consistent structure: the big idea, why it
              matters, key insights and practical takeaways. Automated checks
              review the required structure and evidence anchors; an independent
              validation step checks factual support and actionability. Material
              that does not pass remains unpublished.
            </p>

            <h2>Transparent use of AI</h2>
            <p>
              AI is used to help generate and validate editorial drafts. The
              pipeline is bounded by a monthly usage budget, records model usage
              and stops making new model calls when the configured allowance is
              reached. Automation does not change our responsibility to
              attribute sources and avoid unsupported claims.
            </p>

            <h2>Corrections and feedback</h2>
            <p>
              Readers should verify important technical decisions against the
              original sources linked from each article. The publication is
              still being validated, and its selection criteria and presentation
              will evolve as we learn from readers.
            </p>
          </div>

          <aside className="about-note">
            <span className="eyebrow">Editorial promise</span>
            <p>
              A short list of useful ideas, with enough context to understand
              why they matter.
            </p>
            <Link href="/feed.xml" className="editorial-link">
              Follow the RSS feed <span aria-hidden="true">→</span>
            </Link>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
