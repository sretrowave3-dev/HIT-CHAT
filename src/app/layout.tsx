import type { Metadata } from 'next';
import { Bungee, Mukta, Space_Mono, Yatra_One } from 'next/font/google';
import './globals.css';

const bungee = Bungee({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-bungee',
  display: 'swap',
});

const yatraOne = Yatra_One({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-yatra',
  display: 'swap',
});

const spaceMono = Space_Mono({
  weight: ['400', '700'],
  subsets: ['latin'],
  variable: '--font-space-mono',
  display: 'swap',
});

const mukta = Mukta({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-mukta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MEETIOUR — Late-Night Strangers, GCs & Leaderboards',
  description:
    'A privacy-first stranger chat & group chat platform built to beat loneliness. Google-verified safety, anonymous personas, near-you discovery, and live GC leaderboards.',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><rect width='24' height='24' fill='%23D7191F'/><rect x='4' y='4' width='16' height='16' fill='%23F2A33A' stroke='%232A0A08' stroke-width='2'/><circle cx='12' cy='12' r='4' fill='%23F7D63C'/></svg>",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bungee.variable} ${yatraOne.variable} ${spaceMono.variable} ${mukta.variable}`}
    >
      <body className="font-body antialiased selection:bg-poster-mustard selection:text-poster-ink min-h-screen">
        <div className="poster-grain-overlay" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
