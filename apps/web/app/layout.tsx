import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { AnalyticsConsent } from "../components/analytics-consent";
import {
  HeaderAccountFallback,
  HeaderAccountLink,
  TabAccountFallback,
  TabAccountLink,
} from "../components/account-entry";
import { Brand, Icon } from "../components/brand";
import {
  BellLink,
  MobileMenu,
  MobileMenuFallback,
  SiteNav,
  SiteNavFallback,
} from "../components/site-nav";
import { gaMeasurementId, googleSiteVerification, siteUrl } from "../lib/seo";
import "./globals.css";

const sans = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const google = googleSiteVerification();

const FOOTER_GROUPS = [
  {
    title: "Rent",
    extra: true,
    links: [
      { href: "/search", label: "Find a vehicle" },
      { href: "/account", label: "Your bookings" },
      { href: "/partner", label: "For dealers" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/how-it-works", label: "How booking works" },
      { href: "/faq", label: "Questions" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Policies",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      { href: "/refunds", label: "Refunds" },
    ],
  },
];

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Dwijo",
    template: "%s · Dwijo",
  },
  description: "Book a scooter or bike from a verified rental partner.",
  openGraph: { siteName: "Dwijo", type: "website" },
  ...(google ? { verification: { google } } : {}),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip bg-mist text-navy">
        <header className="site-header sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6 md:py-3 lg:px-8">
            <Suspense fallback={<MobileMenuFallback />}>
              <MobileMenu />
            </Suspense>
            <Link
              href="/search"
              aria-label="Dwijo home"
              className="inline-flex min-h-11 items-center"
            >
              <Brand />
            </Link>
            <nav aria-label="App" className="hidden items-center gap-2 md:flex">
              <Suspense fallback={<SiteNavFallback />}>
                <SiteNav />
              </Suspense>
            </nav>
            <div className="flex items-center gap-4">
              <BellLink />
              <span className="hidden md:inline-flex">
                <Suspense fallback={<HeaderAccountFallback />}>
                  <HeaderAccountLink />
                </Suspense>
              </span>
            </div>
          </div>
        </header>
        <div className="page-shell mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-6 sm:px-6 sm:pt-8">
          {children}
        </div>
        <footer className="site-footer mt-10 border-t border-line bg-white">
          <div className="footer-inner mx-auto w-full max-w-5xl px-4 sm:px-6">
            <div className="footer-brand">
              <Brand />
              <p className="mt-3 max-w-xs text-sm leading-6 text-muted">
                Cars, bikes and scooties from verified rental shops.
              </p>
            </div>
            <nav aria-label="Footer" className="footer-links">
              {FOOTER_GROUPS.map((group) => (
                <div key={group.title} className="footer-group" data-extra={group.extra}>
                  <p className="footer-title">{group.title}</p>
                  {group.links.map((link) => (
                    <Link key={link.href} href={link.href} className="footer-link">
                      {link.label}
                    </Link>
                  ))}
                </div>
              ))}
            </nav>
          </div>
          <div className="footer-base mx-auto w-full max-w-5xl px-4 sm:px-6">
            <p>© Dwijo · Guwahati, Assam</p>
            <p className="footer-emergency">
              Emergency?{" "}
              <a href="tel:112" className="footer-link font-semibold">
                Call 112
              </a>
            </p>
          </div>
        </footer>
        <nav
          aria-label="App"
          className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden"
        >
          <div className="mx-auto flex w-full max-w-lg">
            <Link
              href="/search"
              className="inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold text-blue"
            >
              <Icon name="home" />
              Home
            </Link>
            <Link
              href="/account"
              className="inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted"
            >
              <Icon name="bookings" />
              Bookings
            </Link>
            <Suspense fallback={<TabAccountFallback />}>
              <TabAccountLink />
            </Suspense>
          </div>
        </nav>
        <AnalyticsConsent measurementId={gaMeasurementId()} />
      </body>
    </html>
  );
}
