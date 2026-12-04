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
  PhoneMenuButton,
  BottomTabBar,
  PhoneMenuFallback,
  PhoneSignIn,
  RoleBell,
  SiteNav,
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
];

const POLICY_LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Refunds" },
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
              <span className="flex items-center gap-2 md:hidden">
                <Suspense fallback={null}>
                  <PhoneSignIn />
                </Suspense>
                <Suspense fallback={<PhoneMenuFallback />}>
                  <PhoneMenuButton />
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
        <footer className="site-footer mt-10 hidden border-t border-line bg-white md:block">
          <div className="footer-inner mx-auto w-full max-w-5xl px-4 sm:px-6">
            <div className="footer-brand">
              <Brand />
              <p className="mt-3 max-w-xs text-sm leading-6 text-muted">
                Cars, bikes and scooties from verified rental shops in Guwahati.
              </p>
              <Link href="/partner" className="footer-cta">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue shadow-[0_4px_12px_rgba(9,38,91,0.08)]">
                  <Icon name="store" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-extrabold text-navy">
                    Run a rental shop?
                  </span>
                  <span className="text-[max(0.8125rem,12px)] text-muted">
                    List your vehicles on Dwijo
                  </span>
                </span>
                <Icon name="chevron" className="ml-auto size-4 shrink-0 text-blue" />
              </Link>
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
          <div className="footer-emergency mx-auto w-full max-w-5xl px-4 sm:px-6">
            <a href="tel:112" className="footer-sos">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#be123c] text-white">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
                </svg>
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-extrabold">Emergency on a trip?</span>
                <span className="text-[max(0.8125rem,12px)]">
                  Call 112, then tell the shop
                </span>
              </span>
            </a>
          </div>
          <div className="footer-base mx-auto w-full max-w-5xl px-4 sm:px-6">
            <p>© Dwijo · Guwahati, Assam</p>
            <nav aria-label="Policies" className="flex gap-4">
              {POLICY_LINKS.map((link) => (
                <Link key={link.href} href={link.href} className="footer-policy">
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        </footer>
        <Suspense fallback={null}>
          <BottomTabBar />
        </Suspense>
        <AnalyticsConsent measurementId={gaMeasurementId()} />
      </body>
    </html>
  );
}
