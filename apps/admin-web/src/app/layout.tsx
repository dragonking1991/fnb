import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { getPreferences } from '@/lib/server-context';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'FnB Cloud', template: '%s · FnB Cloud' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F8FB' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1120' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, theme } = await getPreferences();
  // Theme comes from a cookie and is applied server-side: no flash, no inline script.
  return (
    <html lang={locale} data-theme={theme} suppressHydrationWarning>
      <body className="min-h-dvh bg-canvas text-fg">{children}</body>
    </html>
  );
}
