import type { Metadata } from 'next';
import { getSiteUrl } from '../lib/site-url';
import '../../../web/src/app/globals.css';

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: 'CoreSignal — Engineering signal. Zero noise.',
    template: '%s | CoreSignal',
  },
  description:
    'A daily signal of the most useful ideas in software engineering.',
  openGraph: {
    type: 'website',
    siteName: 'CoreSignal',
    title: 'CoreSignal — Engineering signal. Zero noise.',
    description:
      'A daily, carefully curated briefing on the engineering ideas worth your attention.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
