import type { ReactNode } from 'react';
import Link from 'next/link';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import Providers from './providers';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
});

export const metadata = {
  title: 'Orcas Upgrade Checker',
  description: 'Validate Azure PostgreSQL & MySQL major version upgrades',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        className={`min-h-screen antialiased ${geistSans.variable} ${geistMono.variable}`}
      >
        <Providers>
          <div className="min-h-screen">
            <header className="sticky top-0 z-50 border-b border-[#d4e8d0] bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90">
              <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-6 py-3.5">
                <Link
                  href="/"
                  aria-label="Go to front page"
                  className="flex items-center gap-3 rounded-lg px-1 py-1 transition-colors hover:bg-[#BBDDF2]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#72C1F2] focus-visible:ring-offset-2"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#72C1F2] to-[#86A641]">
                    <svg
                      viewBox="0 0 64 64"
                      className="h-6 w-6 text-white"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M6 34c6-10 18-16 30-16 11 0 20 4 22 11-2 7-11 13-22 13-7 0-13-2-18-5l-8 6 2-10-6-4z"
                        fill="currentColor"
                        opacity="0.9"
                      />
                      <path
                        d="M22 25c4-5 12-8 19-8"
                        stroke="rgba(255,255,255,0.6)"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <circle cx="42" cy="28" r="2.5" fill="white" opacity="0.3" />
                    </svg>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-semibold text-[#1a2e1f]">
                      Orcas Upgrade Checker
                    </span>
                    <span className="text-xs font-medium text-[#58732F]">
                      Azure database upgrade validation
                    </span>
                  </div>
                </Link>
              </div>
            </header>
            <main className="mx-auto w-full max-w-7xl px-6 py-8 md:py-10">{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
