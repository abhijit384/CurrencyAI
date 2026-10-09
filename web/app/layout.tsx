import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';
import { Navbar, Footer } from '@/components/Chrome';
import { themeBootstrap } from '@/lib/theme';
import { headers } from 'next/headers';
import { isAndroidBrowser } from '@/lib/platform';
import { AndroidInstallOnlyPage } from '@/components/AndroidInstallOnlyPage';
const url = process.env.SITE_URL || 'http://localhost:3000';
export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: {
    default: 'CurrencyAI — AI-Powered Indian Currency Recognition',
    template: '%s · CurrencyAI',
  },
  description:
    'Recognize Indian currency with accessible AI assistance, voice guidance and visible consistency analysis.',
  applicationName: 'CurrencyAI',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'CurrencyAI' },
  icons: { icon: [{url:'/favicon.ico'},{url:'/favicon-32.png',sizes:'32x32',type:'image/png'}], apple: '/apple-touch-icon.png' },
  openGraph: {
    title: 'CurrencyAI — Scan. Identify. Hear the result.',
    description: 'AI-powered Indian currency recognition & assistance.',
    images: ['/social.png'],
  },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#07110e',
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const userAgent = (await headers()).get('user-agent');
  if (isAndroidBrowser(userAgent)) {
    return (
      <html lang="en">
        <body><AndroidInstallOnlyPage /></body>
      </html>
    );
  }
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body>
        <Providers>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <Navbar />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
