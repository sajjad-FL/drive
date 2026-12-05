import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoCard, InfoHero, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Refunds and cancellation",
  description: "How cancelling a Dwijo booking works, and who settles any money paid.",
  path: "/refunds",
});

export default function RefundsPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            { name: "Refunds and cancellation", path: "/refunds" },
          ]),
        ])}
      />
      <InfoHero
        icon="refund"
        eyebrow="Money back"
        title="Refunds and cancellation"
        lead="Booking on Dwijo is free and nothing is paid in the app. Any advance and the rent are paid to the shop. The advance is part of the rent and is not refunded."
      />
      <InfoCard>
        <ul className="check-list">
          <li>
            If the shop says no, or does not answer in time, the request ends and the
            vehicle is freed. You have paid nothing in the app.
          </li>
          <li>
            If your plans change, cancel the booking from your trips so the shop knows.
          </li>
          <li>
            If you paid the shop an advance, whether you get it back is between you and the
            shop. Agree it with them when they call to confirm.
          </li>
          <li>
            If nobody collects the vehicle within the no-show time after pickup, the booking
            ends.
          </li>
          <li>
            If a shop lets you down, tell us from the Contact page and we will follow it up.
          </li>
        </ul>
        <p>
          One date change is free when you ask early enough and the vehicle is still free.
          Late fees and damage are paid to the shop. They are not a
          refund.
        </p>
      </InfoCard>
      <RelatedPages hrefs={["/how-it-works", "/terms", "/faq"]} />
    </PageMain>
  );
}
