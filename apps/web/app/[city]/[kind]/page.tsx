import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TownFleet } from "../../../components/town-fleet";
import { loadFleet } from "../../../lib/catalog";
import { townBySlug } from "../../../lib/listing";
import { pageMeta } from "../../../lib/seo";

const KINDS = {
  "bike-rental": { type: "bike", label: "Bike rental" },
  "scooty-rental": { type: "scooter", label: "Scooty rental" },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string; kind: string }>;
}): Promise<Metadata> {
  const { city, kind } = await params;
  const path = `/${city}/${kind}`;
  const town = townBySlug(city);
  const rental = KINDS[kind as keyof typeof KINDS];
  if (!town || !rental) {
    return pageMeta({
      title: "Page not found",
      description: "That rental page is not published.",
      path,
      index: false,
    });
  }
  const fleet = await loadFleet(town.locality);
  const listed =
    fleet.status === "ok" &&
    fleet.data.vehicles.some((vehicle) => vehicle.type === rental.type);
  if (!listed) {
    return pageMeta({
      title: "Page not found",
      description: `${rental.label} in ${town.name} is not available right now.`,
      path,
      index: false,
    });
  }
  return pageMeta({
    title: `${rental.label} in ${town.name}`,
    description: `${rental.label} from verified shops in ${town.name}. Prices are the shops' own rates.`,
    path,
    index: false,
  });
}

export default function RentalPage({
  params,
}: {
  params: Promise<{ city: string; kind: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto w-full max-w-lg px-4 py-8 text-lg">Loading vehicles…</p>
      }
    >
      <Rental params={params} />
    </Suspense>
  );
}

async function Rental({ params }: { params: Promise<{ city: string; kind: string }> }) {
  const { city, kind } = await params;
  if (kind !== "bike-rental" && kind !== "scooty-rental") notFound();
  const town = townBySlug(city);
  if (!town) notFound();
  return <TownFleet params={params} kind={kind} />;
}
