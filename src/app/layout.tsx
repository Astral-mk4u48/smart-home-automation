import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://smart-home-automation-zeta.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: 'HomeDeck · Smart Home Automation Dashboard',
  description:
    'Single-surface smart home control deck with instant device switching, live energy telemetry, deterministic automation rules, and one-click home save states.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'HomeDeck · Smart Home Automation Dashboard',
    description:
      'Direct smart home control without vendor launcher bloat: instant device switching, live watt telemetry, automation rules, and home save states.',
    url: '/',
    siteName: 'HomeDeck',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HomeDeck · Smart Home Automation Dashboard',
    description:
      'Direct smart home control with live energy telemetry, automation rules, and one-click home save states.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-[100svh] bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
