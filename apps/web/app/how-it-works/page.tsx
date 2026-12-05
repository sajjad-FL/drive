import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoCard, InfoHero, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "How to rent a scooter or bike in Guwahati",
  description:
    "How a Dwijo booking works, step by step: choose a vehicle, sign in with your phone, send a free booking request, and collect it from the shop.",
  path: "/how-it-works",
});

export default function HowItWorksPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            { name: "How booking works", path: "/how-it-works" },
          ]),
        ])}
      />
      <InfoHero
        icon="steps"
        eyebrow="Booking guide"
        title="How booking works"
        lead="From a phone code to handing the keys back, in eight steps."
      />
      <InfoCard>
        <ol className="relative flex flex-col before:absolute before:top-5 before:bottom-5 before:left-5 before:w-0.5 before:bg-sky-line before:content-['']">
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            1
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Choose a vehicle</h2>
            <p className="text-base leading-7 text-navy/80">Open a town that has vehicles, and choose a scooter or a bike.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            2
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Sign in with your phone</h2>
            <p className="text-base leading-7 text-navy/80">Create an account with your name, phone number and a password.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            3
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Have your licence ready</h2>
            <p className="text-base leading-7 text-navy/80">Carry your original driving licence for that vehicle. The shop checks it when you pick up.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            4
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Send a booking request</h2>
            <p className="text-base leading-7 text-navy/80">Booking is free. Nothing is paid in the app. Your request goes to the shop and the vehicle is held for you while they reply.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            5
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">The shop calls you</h2>
            <p className="text-base leading-7 text-navy/80">The shop calls you to confirm and agree the price. They may ask for an advance to hold the vehicle. The advance is part of the rent and is not refunded. You pay the rest to the shop at handover. If the shop is closed, the time to reply starts when it opens.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            6
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Pick it up</h2>
            <p className="text-base leading-7 text-navy/80">At pickup the shop checks your original licence, photographs the vehicle, and enters the code shown on your phone. The trip starts only after that.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            7
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Bring it back</h2>
            <p className="text-base leading-7 text-navy/80">Bring it back with the fuel rule on the vehicle page. A late return and damage are paid to the shop and written down in the app.</p>
          </div>
        </li>
        <li className="relative flex gap-4 pb-6 last:pb-0">
          <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.8)]">
            8
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="text-lg font-bold text-navy">Leave a review</h2>
            <p className="text-base leading-7 text-navy/80">After the trip is complete you can leave one review for that booking.</p>
          </div>
        </li>
        </ol>
      </InfoCard>
      <RelatedPages hrefs={["/", "/faq", "/refunds"]} />
    </PageMain>
  );
}
