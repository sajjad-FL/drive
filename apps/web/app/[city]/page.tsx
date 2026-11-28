import type { Metadata } from "next";
import { Suspense } from "react";
import { TownFleet } from "../../components/town-fleet";
import { loadFleet } from "../../lib/catalog";
import { townBySlug } from "../../lib/listing";
import { pageMeta } from "../../lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city } = await params;
  const town = townBySlug(city);
  const path = `/${city}`;
  if (!town) {
    return pageMeta({
      title: "Page not found",
      description: "That town is not published.",
      path,
      index: false,
    });
  }
  const fleet = await loadFleet(town.locality);
  if (fleet.status !== "ok" || fleet.data.vehicles.length === 0) {
    return pageMeta({
      title: "Page not found",
      description: `${town.name} has no vehicle to book right now.`,
      path,
      index: false,
    });
  }
  return pageMeta({
    title: `Scooter and bike rental in ${town.name}`,
    description: `Scooters and bikes free to book in ${town.name}, with each shop's own price. ${fleet.data.vehicles.length} vehicles listed.`,
    path,
    index: false,
  });
}

export default function CityPage({ params }: { params: Promise<{ city: string }> }) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto w-full max-w-lg px-4 py-8 text-lg">Loading vehicles…</p>
      }
    >
      <TownFleet params={params} kind="all" />
    </Suspense>
  );
}
