import type { Metadata } from "next";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoHero, InfoIcon, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Scooter and bike rental questions",
  description:
    "Answers about renting a scooter or bike in Guwahati on Dwijo: what you pay in the app, reviews, cars, cancelling, and towns.",
  path: "/faq",
});

export default function FaqPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            { name: "Questions", path: "/faq" },
          ]),
        ])}
      />
      <InfoHero
        icon="question"
        eyebrow="Help"
        title="Questions"
        lead="Short answers about paying, reviews, cars, cancelling, and towns."
      />
      <div className="flex flex-col gap-3">
        <details className="group rounded-2xl border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.04)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]" open>
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="flex-1 text-base font-bold text-navy sm:text-lg">Do I pay anything in the app?</h2>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue transition-transform group-open:rotate-45">
              <InfoIcon name="plus" className="size-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-base leading-7 text-navy/80">
            {"No. Booking is free. We send your request to the shop, and the shop calls you to confirm and agree the price. The shop may ask for an advance to hold the vehicle. The advance is part of the rent and is not refunded. You pay the rest to the shop at handover, not to Dwijo."}
          </p>
        </details>
        <details className="group rounded-2xl border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.04)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="flex-1 text-base font-bold text-navy sm:text-lg">Why does a vehicle say New?</h2>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue transition-transform group-open:rotate-45">
              <InfoIcon name="plus" className="size-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-base leading-7 text-navy/80">
            {"New means nobody has left a review yet. A rating appears only after a completed trip has a review. We do not fill in a score."}
          </p>
        </details>
        <details className="group rounded-2xl border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.04)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="flex-1 text-base font-bold text-navy sm:text-lg">Can I book a car?</h2>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue transition-transform group-open:rotate-45">
              <InfoIcon name="plus" className="size-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-base leading-7 text-navy/80">
            {CARS_ENABLED
                ? "Yes. Cars are open for booking."
                : "Not yet. Launch rentals are scooters and bikes. Cars stay off until they are opened."}
          </p>
        </details>
        <details className="group rounded-2xl border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.04)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="flex-1 text-base font-bold text-navy sm:text-lg">What if I need to cancel?</h2>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue transition-transform group-open:rotate-45">
              <InfoIcon name="plus" className="size-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-base leading-7 text-navy/80">
            {"Cancel the booking from your trips so the shop knows and can free the vehicle. Nothing is paid in the app, so there is nothing to refund here. If you paid the shop an advance, settle it with the shop."}
          </p>
        </details>
        <details className="group rounded-2xl border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.04)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="flex-1 text-base font-bold text-navy sm:text-lg">Which towns are listed?</h2>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue transition-transform group-open:rotate-45">
              <InfoIcon name="plus" className="size-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-base leading-7 text-navy/80">
            {"A town page is published only when the shops there have a vehicle you can book. The home page lists those towns."}
          </p>
        </details>
      </div>
      <RelatedPages hrefs={["/how-it-works", "/refunds", "/contact"]} />
    </PageMain>
  );
}
