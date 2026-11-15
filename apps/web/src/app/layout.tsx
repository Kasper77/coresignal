import type { Metadata } from 'next';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: {
    default: 'CoreSignal — Engineering signal. Zero noise.',
    template: '%s | CoreSignal',
  },
  description:
    'A daily, carefully curated briefing on the engineering ideas worth your attention.',
  openGraph: {
    type: 'website',
    siteName: 'CoreSignal',
    title: 'CoreSignal — Engineering signal. Zero noise.',
    description:
      'A daily signal of the most useful ideas in software engineering.',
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
