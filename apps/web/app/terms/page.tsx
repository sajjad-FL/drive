import type { Metadata } from "next";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoCard, InfoHero, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Terms",
  description: "The terms for booking a vehicle from a verified shop on Dwijo.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            { name: "Terms", path: "/terms" },
          ]),
        ])}
      />
      <InfoHero
        icon="file"
        eyebrow="The rules"
        title="Terms"
        lead="Dwijo lets you book a vehicle from a verified local shop. The shop hands the vehicle over and takes it back. A town is listed only when it has a vehicle you can book."
      />
      <InfoCard>
        <p>
          You need a driving licence that the shop can check, valid until you return the
          vehicle, and valid for that kind of vehicle.{" "}
          {CARS_ENABLED ? "Cars can be booked." : "Cars are not offered for booking yet."}{" "}
          The price on the booking is the price you pay for that trip. Later changes to the
          shop&apos;s rate card do not change a booking already made.
        </p>
        <p>
          Booking in the app is free. Dwijo connects you with the shop, and the shop calls
          you to confirm. You pay the rent to the shop, as you agree with them. Any advance
          is part of the rent and is not refunded; the shop collects the rest at handover. Rent is by the day and the half day of 12 hours. A late return and damage are also paid to the shop and recorded on the booking.
        </p>
      </InfoCard>
      <RelatedPages hrefs={["/privacy", "/refunds", "/how-it-works"]} />
    </PageMain>
  );
}
