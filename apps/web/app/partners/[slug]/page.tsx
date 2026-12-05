import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { Loader } from "../../../components/loader";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../../components/json-ld";
import { Icon } from "../../../components/brand";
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

export default function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  return (
    <Suspense fallback={<Loader label="Loading this shop…" />}>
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
      <DealerFleet shop={shop} path={canonical} type={asked} free={free?.ids ?? null} />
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

function DealerFleet({
  shop,
  path,
  type,
  free,
}: {
  shop: { vehicles: Listing[] };
  path: string;
  type?: string;
  /** Vehicles free tomorrow. Null when it could not be checked: no tags then. */
  free: Set<string> | null;
}) {
  // Only the types this shop has, each with its count.
  const count = (id: string) =>
    id
      ? shop.vehicles.filter((vehicle) => vehicle.type === id).length
      : shop.vehicles.length;
  const kinds = (
    [
      ["", "All"],
      ["bike", "Bikes"],
      ["scooter", "Scooters"],
      ...(CARS_ENABLED ? [["car", "Cars"] as const] : []),
    ] as const
  ).filter(([id]) => id === "" || count(id) > 0);
  const selected = kinds.some(([id]) => id === type && id !== "") ? type : "";
  const listed = selected
    ? shop.vehicles.filter((vehicle) => vehicle.type === selected)
    : shop.vehicles;
  // Free ones first, booked ones after, each group in the shop's own order.
  const listedFree = free ? shop.vehicles.filter((v) => free.has(v.id)).length : 0;
  const vehicles = free
    ? [...listed.filter((v) => free.has(v.id)), ...listed.filter((v) => !free.has(v.id))]
    : listed;
  return (
    <>
      <div className="-mb-1 flex items-end justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">Vehicles at this shop</h2>
        {free ? (
          <span className="mb-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-1 text-xs font-bold text-ok">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
            {listedFree} free tomorrow
          </span>
        ) : null}
      </div>
      {kinds.length > 2 ? (
        // A segmented control: the chosen type sits on a raised white pill.
        <nav
          className="flex gap-1 rounded-2xl bg-[#e9eef6] p-1"
          aria-label="Vehicle type"
        >
          {kinds.map(([id, label]) => {
            const current = (selected || "") === id;
            return (
              <Link
                key={label}
                href={id ? `${path}?type=${id}` : path}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm transition-colors ${
                  current
                    ? "bg-white font-extrabold text-navy shadow-[0_1px_2px_rgba(9,38,91,0.08),0_4px_12px_rgba(9,38,91,0.08)]"
                    : "font-semibold text-muted hover:bg-white/60 hover:text-navy"
                }`}
              >
                {label}
                <span
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-px text-[11px] font-bold ${
                    current ? "bg-blue text-white" : "bg-white/80 text-muted"
                  }`}
                >
                  {count(id)}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}
      {vehicles.length === 0 ? (
        <p className="text-base text-muted">
          No vehicle of that type is listed at this shop right now.
        </p>
      ) : (
        <div className="grid gap-4">
          {vehicles.map((vehicle) => (
            <ResultCard
              key={vehicle.id}
              vehicle={vehicle}
              availability={free ? (free.has(vehicle.id) ? "free" : "booked") : undefined}
            />
          ))}
        </div>
      )}
    </>
  );
}
