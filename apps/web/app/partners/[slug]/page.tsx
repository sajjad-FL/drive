import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../../components/json-ld";
import { PageMain, TextLink, TypeChip } from "../../../components/page-main";
import { HourList, VehicleCard } from "../../../components/vehicle-card";
import { loadShop } from "../../../lib/catalog";
import {
  idFromSlug,
  partnerPath,
  reviewLabel,
  townInAddress,
  type Listing,
} from "../../../lib/listing";
import { pageMeta } from "../../../lib/seo";
import { breadcrumbList, graph, shopNode } from "../../../lib/structured";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const id = idFromSlug(slug);
  const path = `/partners/${slug}`;
  if (!id) {
    return pageMeta({
      title: "Page not found",
      description: "That shop is not listed.",
      path,
      index: false,
    });
  }
  const loaded = await loadShop(id);
  if (loaded.status !== "ok") {
    return pageMeta({
      title: "Page not found",
      description: "That shop is not listed.",
      path,
      index: false,
    });
  }
  const shop = loaded.data;
  return pageMeta({
    title: shop.shopName,
    description: `${shop.shopName} in the DriveKhom catalogue. ${reviewLabel(shop.reviewCount, shop.rating)}.`,
    path: partnerPath(shop),
    image: shop.vehicles[0]?.photos[0]?.url,
  });
}

export default function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto w-full max-w-lg px-4 py-8 text-lg">Loading this shop…</p>
      }
    >
      <Shop params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Shop({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const { slug } = await params;
  const asked = (await searchParams).type;
  const id = idFromSlug(slug);
  if (!id) notFound();
  const loaded = await loadShop(id);
  if (loaded.status === "missing") notFound();
  if (loaded.status !== "ok") {
    return (
      <PageMain>
        <h1 className="text-4xl font-semibold tracking-tight text-navy">
          This shop could not be loaded
        </h1>
        <TextLink href="/">Back to the home page</TextLink>
      </PageMain>
    );
  }
  const shop = loaded.data;
  const canonical = partnerPath(shop);
  if (canonical !== `/partners/${slug}`) permanentRedirect(canonical);

  const town = shop.pickupPoints
    .map((point) => townInAddress(point.address))
    .find(Boolean);

  return (
    <PageMain>
      <JsonLd
        data={graph([
          shopNode(shop, canonical),
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            ...(town ? [{ name: town.name, path: `/${town.slug}` }] : []),
            { name: shop.shopName, path: canonical },
          ]),
        ])}
      />
      <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-blue uppercase">Dealer</p>
        <h1 className="text-3xl font-semibold tracking-tight text-navy">
          {shop.shopName}
        </h1>
        <p className="text-lg text-navy/80">
          {reviewLabel(shop.reviewCount, shop.rating)}
        </p>
      </section>
      <p className="text-lg leading-8 text-navy/80">
        A verified rental shop. The prices on each vehicle are the shop&apos;s rates. You
        pay the booking fee in the app and the rest, plus the refundable deposit, when you
        collect the vehicle.
      </p>
      {shop.pickupPoints.map((point) => (
        <section key={point.id} className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold">{point.name}</h2>
          <p className="text-lg leading-7">{point.address}</p>
          <HourList hours={point.openingHours} />
        </section>
      ))}
      <nav className="flex flex-col" aria-label="Related pages">
        {town ? <TextLink href={`/${town.slug}`}>Rentals in {town.name}</TextLink> : null}
        <TextLink href="/how-it-works">How booking works</TextLink>
      </nav>
      <DealerFleet shop={shop} path={canonical} type={asked} />
    </PageMain>
  );
}

function DealerFleet({
  shop,
  path,
  type,
}: {
  shop: { vehicles: Listing[] };
  path: string;
  type?: string;
}) {
  const kinds = [
    ["", "All"],
    ["bike", "Bikes"],
    ["scooter", "Scooters"],
    ...(CARS_ENABLED ? [["car", "Cars"] as const] : []),
  ] as const;
  const selected = kinds.some(([id]) => id === type && id !== "") ? type : "";
  const vehicles = selected
    ? shop.vehicles.filter((vehicle) => vehicle.type === selected)
    : shop.vehicles;
  return (
    <>
      <nav className="flex flex-wrap gap-2" aria-label="Vehicle type">
        {kinds.map(([id, label]) => (
          <TypeChip
            key={label}
            href={id ? `${path}?type=${id}` : path}
            current={(selected || "") === id}
          >
            {label}
          </TypeChip>
        ))}
      </nav>
      {vehicles.length === 0 ? (
        <p className="text-lg">
          No vehicle of that type is listed at this shop right now.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {vehicles.map((vehicle) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} />
          ))}
        </div>
      )}
    </>
  );
}
