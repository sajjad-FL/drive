import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { Loader } from "../../../components/loader";
import { JsonLd } from "../../../components/json-ld";
import { Icon } from "../../../components/brand";
import { DealerFleet, DealerFleetItem } from "../../../components/dealer-fleet";
import { PageMain, TextLink } from "../../../components/page-main";
import { ResultCard } from "../../../components/result-card";
import { BookingSteps, PickupCard, Rating } from "../../../components/vehicle-card";
import { loadFreeIds, loadShop } from "../../../lib/catalog";
import {
  idFromSlug,
  kindsPhrase,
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
  const town = shop.pickupPoints
    .map((point) => townInAddress(point.address))
    .find(Boolean);
  const offer = `${kindsPhrase(shop.vehicles)} rental${town ? ` in ${town.name}` : ""}`;
  return pageMeta({
    title: `${shop.shopName}, ${offer}`,
    description: `${shop.shopName} is a verified shop for ${offer}. See prices, address and opening hours, and book on Dwijo.${shop.reviewCount > 0 ? ` Rated ${reviewLabel(shop.reviewCount, shop.rating)}.` : ""}`,
    path: partnerPath(shop),
    image: shop.vehicles[0]?.photos[0]?.url,
  });
}

export default function PartnerPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<Loader label="Loading this shop…" />}>
      <Shop params={params} />
    </Suspense>
  );
}

async function Shop({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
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
  const bannerPhoto = shop.vehicles.find((vehicle) => vehicle.photos[0])?.photos[0];
  // Availability is per request: tomorrow moves, and bookings change it.
  await connection();
  const free = await loadFreeIds(shop);

  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          shopNode(shop, canonical),
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            ...(town ? [{ name: town.name, path: `/${town.slug}` }] : []),
            { name: shop.shopName, path: canonical },
          ]),
        ])}
      />
      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)]">
        <div className="relative flex h-40 items-center justify-center bg-linear-to-br from-[#0b2a6b] via-[#0a4fd0] to-[#2d8cff] sm:h-52">
          {bannerPhoto ? (
            <Image
              src={bannerPhoto.url}
              alt=""
              fill
              sizes="(max-width: 48rem) 100vw, 48rem"
              priority
              className="object-cover"
            />
          ) : null}
        </div>
        <div className="relative flex flex-col gap-2 p-5 pt-12 sm:p-7 sm:pt-14">
          <span className="absolute -top-9 left-5 flex size-[4.5rem] items-center justify-center rounded-[22px] border-4 border-white bg-sky text-blue shadow-[0_10px_24px_rgba(9,38,91,0.18)] sm:left-7">
            <Icon name="store" className="size-8" />
          </span>
          <p className="inline-flex w-fit items-center gap-1 rounded-full bg-ok-soft px-2.5 py-1 text-xs font-extrabold tracking-wide text-ok">
            <Icon name="shield" className="size-4" />
            VERIFIED DEALER
          </p>
          <h1 className="text-3xl font-black tracking-tight text-navy">
            {shop.shopName}
          </h1>
          <p className="flex items-center gap-2 text-sm">
            <Rating count={shop.reviewCount} rating={shop.rating} />
          </p>
          <ul className="mt-1 flex flex-wrap gap-2 text-[max(0.8125rem,12px)] font-semibold text-navy">
            <li className="rounded-full bg-mist px-3 py-1">
              {shop.vehicles.length} {shop.vehicles.length === 1 ? "vehicle" : "vehicles"}
            </li>
            {town ? (
              <li className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1">
                <Icon name="pin" className="size-3.5" />
                {town.name}
              </li>
            ) : null}
            <li className="rounded-full bg-mist px-3 py-1">Free to book</li>
          </ul>
        </div>
      </section>
      <ShopVehicles shop={shop} free={free?.ids ?? null} />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">
          {shop.pickupPoints.length === 1 ? "Where to pick up" : "Pickup points"}
        </h2>
        {shop.pickupPoints.map((point) => (
          <PickupCard key={point.id} point={point} title="Pickup point" />
        ))}
      </section>
      <BookingSteps />
      <nav className="flex flex-wrap gap-x-5" aria-label="Related pages">
        {town ? <TextLink href={`/${town.slug}`}>Rentals in {town.name}</TextLink> : null}
        <TextLink href="/how-it-works">Full booking guide</TextLink>
      </nav>
    </PageMain>
  );
}

function ShopVehicles({
  shop,
  free,
}: {
  shop: { vehicles: Listing[] };
  free: Set<string> | null;
}) {
  const count = (id: string) =>
    id
      ? shop.vehicles.filter((vehicle) => vehicle.type === id).length
      : shop.vehicles.length;
  const tabs = (
    [
      { id: "", label: "All" },
      { id: "bike", label: "Bikes" },
      { id: "scooter", label: "Scooters" },
      ...(CARS_ENABLED ? [{ id: "car", label: "Cars" }] : []),
    ] as const
  )
    .filter((tab) => tab.id === "" || count(tab.id) > 0)
    .map((tab) => ({ ...tab, count: count(tab.id) }));
  const listed = free
    ? [
        ...shop.vehicles.filter((v) => free.has(v.id)),
        ...shop.vehicles.filter((v) => !free.has(v.id)),
      ]
    : shop.vehicles;
  const freeCount = free ? shop.vehicles.filter((v) => free.has(v.id)).length : null;

  return (
    <DealerFleet tabs={tabs} freeCount={freeCount}>
      {listed.length === 0 ? (
        <p className="text-base text-muted">
          No vehicle of that type is listed at this shop right now.
        </p>
      ) : (
        listed.map((vehicle) => (
          <DealerFleetItem key={vehicle.id} type={vehicle.type}>
            <ResultCard
              vehicle={vehicle}
              availability={free ? (free.has(vehicle.id) ? "free" : "booked") : undefined}
            />
          </DealerFleetItem>
        ))
      )}
    </DealerFleet>
  );
}
