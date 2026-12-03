import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { AnalyticsConsent } from "../components/analytics-consent";
import { NavProgress } from "../components/nav-progress";
import { Brand, Icon } from "../components/brand";
import {
  HeaderAccountFallback,
  HeaderAccountLink,
  PhoneSignIn,
  RoleBell,
  SiteNav,
  TabBar,
  TabBarFallback,
} from "../components/role-nav";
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
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <header className="site-header sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-15 w-full max-w-7xl items-center gap-3 px-4 md:h-18 md:gap-4 md:px-6 lg:px-8">
            <Link
              href="/"
              aria-label="Dwijo home"
              className="inline-flex min-h-11 items-center"
            >
              <Brand tagline="desktop" />
            </Link>
            <nav aria-label="App" className="hidden items-center gap-1 md:ml-4 md:flex">
              <Suspense fallback={null}>
                <SiteNav />
              </Suspense>
            </nav>
            <div className="ml-auto flex items-center gap-2 md:gap-3">
              <Link
                href="/search"
                className="hidden min-h-11 w-72 items-center gap-2.5 rounded-full border border-line bg-[#f6f9fd] py-1.5 pr-1.5 pl-4 text-sm text-muted hover:border-sky-line xl:flex"
              >
                <Icon name="search" className="size-4" />
                Search scooty, bike, car
                <span className="ml-auto flex size-8 items-center justify-center rounded-full bg-blue text-white">
                  <Icon name="search" className="size-4" />
                </span>
              </Link>
              <Suspense fallback={null}>
                <RoleBell />
              </Suspense>
              <span className="md:hidden">
                <Suspense fallback={null}>
                  <PhoneSignIn />
                </Suspense>
              </span>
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
          aria-label="Tabs"
          className="tab-bar fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 rounded-[24px] border border-line bg-white/95 shadow-[0_18px_36px_-12px_rgba(9,38,91,0.3)] backdrop-blur md:hidden"
        >
          <Suspense fallback={<TabBarFallback />}>
            <TabBar />
          </Suspense>
        </nav>
        <AnalyticsConsent measurementId={gaMeasurementId()} />
      </body>
    </html>
  );
}
