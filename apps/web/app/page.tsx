import type { Metadata } from "next";
import { Suspense } from "react";
import { TilesLoader } from "../components/loader";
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
  description: `Rent a ${CARS_ENABLED ? "bike, scooty or car" : "bike or scooty"} in ${TOWNS[0].name} from verified local shops. Compare prices, book for free, and pay the shop directly.`,
  path: "/",
});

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

      <RelatedPages hrefs={["/how-it-works", "/faq", "/contact"]} />
    </PageMain>
  );
}
