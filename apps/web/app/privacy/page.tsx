import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoCard, InfoHero, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Privacy",
  description: "What DriveKhom stores, and how identity documents stay private.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Privacy", path: "/privacy" },
          ]),
        ])}
      />
      <InfoHero
        icon="shield"
        eyebrow="Your data"
        title="Privacy"
        lead="Your phone number is the account. We send a short login code to it and keep the number so the shop and you can see the same booking."
      />
      <InfoCard>
        <p>
          A driving licence, a shop&apos;s rental papers, and other identity documents are
          private. They are not shown on these pages. When someone who is allowed to look
          opens one, the file is served from a short-lived link, that access is logged, and
          the upload records your consent.
        </p>
        <p>
          Listing photos of a scooter or bike are the shop&apos;s public photos. Trip photos
          taken at pickup and return stay with the booking. We do not publish reviews that
          were not left after a completed trip.
        </p>
        <p>
          On this website, Google Analytics loads only after you agree, and only when a
          measurement id is configured. Until then that script is not loaded and no
          analytics cookie is set. Agree is remembered in this browser. Clear the site data
          to be asked again. The Android app does not include an analytics SDK.
        </p>
        <p>
          The app and this site do not offer a way to delete an account.
        </p>
      </InfoCard>
      <RelatedPages hrefs={["/terms", "/refunds", "/contact"]} />
    </PageMain>
  );
}
