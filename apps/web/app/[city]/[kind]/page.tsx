import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RowsLoader } from "../../../components/loader";
import { TownFleet } from "../../../components/town-fleet";
import { loadFleet } from "../../../lib/catalog";
import { formatPaise, lowestDayPaise, townBySlug } from "../../../lib/listing";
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
  const vehicles =
    fleet.status === "ok"
      ? fleet.data.vehicles.filter((vehicle) => vehicle.type === rental.type)
      : [];
  if (fleet.status === "ok" && vehicles.length === 0) {
    return pageMeta({
      title: "Page not found",
      description: `${rental.label} in ${town.name} is not available right now.`,
      path,
      index: false,
    });
  }
  // When the API is down, keep the page's own title and index state.
  const low = lowestDayPaise(vehicles);
  return pageMeta({
    title: `${rental.label} in ${town.name}`,
    description: `${rental.label} in ${town.name} from verified local shops${low == null ? "" : `, from ${formatPaise(low)} a day`}. Pay the booking fee in the app and the rest, plus the refundable deposit, at pickup.`,
    path,
  });
}

export default function RentalPage({
  params,
}: {
  params: Promise<{ city: string; kind: string }>;
}) {
  return (
    <Suspense
      fallback={<RowsLoader label="Loading vehicles…" />}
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
