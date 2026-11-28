import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Privacy",
  description: "What DriveKhom stores, and how identity documents stay private.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Privacy", path: "/privacy" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Privacy</h1>
      <p className="text-lg leading-8 text-navy/80">
        Your phone number is the account. We send a short login code to it and keep the
        number so the shop and you can see the same booking.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        A driving licence, a shop&apos;s rental papers, and other identity documents are
        private. They are not shown on these pages. When someone who is allowed to look
        opens one, the file is served from a short-lived link, that access is logged, and
        the upload records your consent.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        Listing photos of a scooter or bike are the shop&apos;s public photos. Trip photos
        taken at pickup and return stay with the booking. We do not publish reviews that
        were not left after a completed trip.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        On this website, Google Analytics loads only after you agree, and only when a
        measurement id is configured. Until then that script is not loaded and no
        analytics cookie is set. Agree is remembered in this browser. Clear the site data
        to be asked again. The Android app does not include an analytics SDK.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        The app and this site do not offer a way to delete an account.
      </p>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/terms">Terms</TextLink>
        <TextLink href="/refunds">Refunds and cancellation</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
