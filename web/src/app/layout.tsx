import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import './globals.css';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: { default: `${SITE.name}: budgeting in USD and ZiG`, template: `%s · ${SITE.name}` },
  description: 'An offline-first budgeting app for Zimbabwe: USD and ZiG, EcoCash and cash wallets, mukando, IOUs and encrypted backup.',
};

export const viewport: Viewport = { themeColor: '#0F0D1A' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <header className="nav">
            <Link href="/" className="brand" aria-label="myBudget home">
              <span className="brand-mark" aria-hidden>
                m
              </span>
              myBudget
            </Link>
            <nav className="nav-links" aria-label="Main">
              <Link href="/#download">Download</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </header>
          <main>{children}</main>
          <footer className="footer">
            <span>© {new Date().getFullYear()} myBudget · Made in Zimbabwe</span>
            <span>
              <Link href="/privacy">Privacy policy</Link> · <a href={`mailto:${SITE.contactEmail}`}>Contact</a> ·{' '}
              <Link href="/admin">Admin</Link>
            </span>
          </footer>
        </div>
      </body>
    </html>
  );
}
