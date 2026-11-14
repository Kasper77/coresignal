import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CoreSignal — Engineering signal. Zero noise.',
  description:
    'A daily signal of the most useful ideas in software engineering.',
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
