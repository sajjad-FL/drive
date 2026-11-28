import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { cookies } from "next/headers";
import { AnalyticsConsent } from "../components/analytics-consent";
import { Brand, Icon } from "../components/brand";
import { gaMeasurementId, googleSiteVerification, siteUrl } from "../lib/seo";
import "./globals.css";

const sans = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const google = googleSiteVerification();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "DriveKhom",
    template: "%s · DriveKhom",
  },
  description: "Book a scooter or bike from a verified rental partner.",
  openGraph: { siteName: "DriveKhom", type: "website" },
  ...(google ? { verification: { google } } : {}),
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const signedIn = Boolean((await cookies()).get("dk_access")?.value);
  const accountHref = signedIn ? "/account" : "/login";
  const accountLabel = signedIn ? "Account" : "Sign in";
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-mist pb-16 text-navy md:pb-0">
        <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
            <Link href="/" aria-label="DriveKhom home" className="inline-flex min-h-11 items-center">
              <Brand />
            </Link>
            <nav aria-label="App" className="hidden items-center gap-1 md:flex">
              <Link
                href="/"
                className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted hover:bg-mist hover:text-navy"
              >
                Home
              </Link>
              <Link
                href="/search"
                className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted hover:bg-mist hover:text-navy"
              >
                Find a vehicle
              </Link>
              <Link
                href="/account"
                className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted hover:bg-mist hover:text-navy"
              >
                Bookings
              </Link>
              <Link
                href={accountHref}
                className="ml-1 inline-flex min-h-10 items-center rounded-xl bg-blue px-4 text-sm font-semibold text-white"
              >
                {accountLabel}
              </Link>
            </nav>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky px-3 py-1.5 text-xs font-bold text-navy md:hidden">
              <Icon name="pin" className="size-3.5 text-blue" />
              Kokrajhar
            </span>
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-6 sm:px-6 sm:pt-8">
          {children}
        </div>
        <footer className="mt-10 border-t border-line bg-white">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 pt-6 sm:px-6">
            <Brand />
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              One app, the town&apos;s verified rental shops. Pay the booking fee in the
              app and the rest at pickup.
            </p>
          </div>
          <nav
            aria-label="Policies"
            className="mx-auto flex w-full max-w-5xl flex-col px-4 py-3 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:px-6"
          >
            <Link
              href="/how-it-works"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              How booking works
            </Link>
            <Link
              href="/faq"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              Questions
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              Contact
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              Terms
            </Link>
            <Link
              href="/refunds"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-navy"
            >
              Refunds
            </Link>
          </nav>
        </footer>
        <nav
          aria-label="App"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden"
        >
          <div className="mx-auto flex w-full max-w-lg">
            <Link
              href="/"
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
            <Link
              href={accountHref}
              className="inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted"
            >
              <Icon name="profile" />
              {signedIn ? "Profile" : "Sign in"}
            </Link>
          </div>
        </nav>
        <AnalyticsConsent measurementId={gaMeasurementId()} />
      </body>
    </html>
  );
}
