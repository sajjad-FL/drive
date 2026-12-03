import type { Metadata } from "next";
import { Suspense } from "react";
import { TilesLoader } from "../components/loader";
import Image from "next/image";
import { HeroSearch, HeroSearchFallback, PhotoHero, VehicleTypes } from "../components/home-hero";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../components/json-ld";
import { OpenTowns } from "../components/open-towns";
import { RelatedPages } from "../components/info-page";
import { PageMain } from "../components/page-main";
import { TOWNS } from "../lib/listing";
import { pageMeta } from "../lib/seo";
import { graph, siteNodes } from "../lib/structured";

export const metadata: Metadata = pageMeta({
  title: `${CARS_ENABLED ? "Bike, scooty and car" : "Bike and scooty"} rental in ${TOWNS[0].name} · Dwijo`,
  description: `Rent a ${CARS_ENABLED ? "bike, scooty or car" : "bike or scooty"} in ${TOWNS[0].name} from verified local shops. Compare prices, pay the booking fee in the app, and pay the rest at pickup.`,
  path: "/",
});

const STEPS = [
  { art: "/art/feature-browse.webp", text: "Browse dealers and vehicles" },
  { art: "/art/feature-book.webp", text: "Pick your dates and book" },
  { art: "/art/feature-pay.webp", text: "Pay the booking fee" },
  { art: "/art/feature-confirmed.webp", text: "Pay the rest at pickup and ride" },
] as const;

const TRUST = [
  {
    art: "/art/feature-verified.webp",
    title: "Verified shops",
    body: "Papers checked by Dwijo",
  },
  {
    art: "/art/feature-pay.webp",
    title: "Fee now, rest at pickup",
    body: "No full payment upfront",
  },
  {
    art: "/art/feature-reviews.webp",
    title: "Real reviews only",
    body: "From completed trips",
  },
] as const;

export default function Home() {
  return (
    <PageMain plain wide>
      <JsonLd data={graph(siteNodes())} />
      <PhotoHero>
        <Suspense fallback={<HeroSearchFallback />}>
          <HeroSearch />
        </Suspense>
      </PhotoHero>

      <Suspense
        fallback={<TilesLoader label="Loading dealers…" />}
      >
        <OpenTowns />
      </Suspense>

      <Suspense fallback={<TilesLoader label="Loading vehicle types…" />}>
        <VehicleTypes />
      </Suspense>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-extrabold tracking-tight">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li
              key={step.text}
              className="flex items-center gap-3 rounded-[20px] border border-line bg-white p-3 shadow-[0_8px_28px_rgba(9,38,91,0.06)] lg:flex-col lg:items-start lg:p-5"
            >
              <Image
                src={step.art}
                alt=""
                width={240}
                height={224}
                sizes="5rem"
                className="w-16 shrink-0 lg:w-20"
              />
              <span className="flex items-start gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue text-xs font-extrabold text-white">
                  {index + 1}
                </span>
                <span className="text-sm leading-5 font-semibold">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <ul className="grid gap-3 md:grid-cols-3">
        {TRUST.map((item) => (
          <li key={item.title} className="flex items-center gap-3 rounded-[20px] bg-white/80 px-5 py-4 ring-1 ring-line">
            <Image
              src={item.art}
              alt=""
              width={240}
              height={224}
              sizes="3rem"
              className="w-11 shrink-0"
            />
            <span className="flex flex-col">
              <span className="text-sm font-extrabold">{item.title}</span>
              <span className="text-xs text-muted">{item.body}</span>
            </span>
          </li>
        ))}
      </ul>

      <RelatedPages hrefs={["/how-it-works", "/faq", "/contact"]} />
    </PageMain>
  );
}
