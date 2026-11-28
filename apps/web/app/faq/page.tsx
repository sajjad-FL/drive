import type { Metadata } from "next";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Questions",
  description: "Common questions about booking a scooter or bike on DriveKhom.",
  path: "/faq",
});

export default function FaqPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Questions", path: "/faq" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Questions</h1>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">What do I pay in the app?</h2>
        <p className="text-lg leading-8 text-navy/80">
          The booking fee. The rest of the rent and the refundable deposit are paid to the
          shop when you pick the vehicle up. The fee and the rent are shown before you
          pay, and the price stays at the amount locked on the booking.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Why does a vehicle say New?</h2>
        <p className="text-lg leading-8 text-navy/80">
          New means nobody has left a review yet. A rating appears only after a completed
          trip has a review. We do not fill in a score.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Can I book a car?</h2>
        <p className="text-lg leading-8 text-navy/80">
          {CARS_ENABLED
            ? "Yes. Cars are open for booking."
            : "Not yet. Launch rentals are scooters and bikes. Cars stay off until they are opened."}
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">What if I need to cancel?</h2>
        <p className="text-lg leading-8 text-navy/80">
          Cancel early and the booking fee is refunded. Cancel later and part of the fee
          is kept. The exact window is shown before you pay. If the shop rejects the
          request, or does not answer in time, the fee is refunded in full.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Which towns are listed?</h2>
        <p className="text-lg leading-8 text-navy/80">
          A town page is published only when the shops there have a vehicle you can book.
          The home page lists those towns.
        </p>
      </section>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/refunds">Refunds and cancellation</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
