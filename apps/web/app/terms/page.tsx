import type { Metadata } from "next";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Terms",
  description: "The terms for booking a vehicle from a verified shop on DriveKhom.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Terms", path: "/terms" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Terms</h1>
      <p className="text-lg leading-8 text-navy/80">
        DriveKhom lets you book a vehicle from a verified local shop. The shop hands the
        vehicle over and takes it back. A town is listed only when it has a vehicle you
        can book.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        You need a driving licence that the shop can check, valid until you return the
        vehicle, and valid for that kind of vehicle.{" "}
        {CARS_ENABLED ? "Cars can be booked." : "Cars are not offered for booking yet."}{" "}
        The price on the booking is the price you pay for that trip. Later changes to the
        shop&apos;s rate card do not change a booking already made.
      </p>
      <p className="text-lg leading-8 text-navy/80">
        The booking fee is paid in the app. The rest of the rent and the refundable
        deposit are paid to the shop at pickup. Extra kilometres, a late return, and
        damage are also paid to the shop and recorded on the booking.
      </p>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/privacy">Privacy</TextLink>
        <TextLink href="/refunds">Refunds and cancellation</TextLink>
        <TextLink href="/how-it-works">How booking works</TextLink>
      </nav>
    </PageMain>
  );
}
