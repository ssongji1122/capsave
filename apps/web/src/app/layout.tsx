import type { Metadata, Viewport } from 'next';
import { APP_NAME, APP_NAME_KO, ARCHIVE_PROMISE, LAUNCH_TAGLINE } from '@scrave/shared';
import { SITE_ORIGIN } from '@/lib/site-config';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: `${APP_NAME} ${APP_NAME_KO} — ${LAUNCH_TAGLINE}`,
  description: ARCHIVE_PROMISE,
  appleWebApp: { capable: true, title: 'Scrave', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
