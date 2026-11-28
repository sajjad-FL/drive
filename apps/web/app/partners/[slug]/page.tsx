import type { Metadata } from "next";
import Image from "next/image";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { JsonLd } from "../../../components/json-ld";
import { Icon } from "../../../components/brand";
import { PageMain, TabLink, TextLink } from "../../../components/page-main";
import { HourList, Rating, VehicleCard } from "../../../components/vehicle-card";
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
  const bannerPhoto = shop.vehicles.find((vehicle) => vehicle.photos[0])?.photos[0];

  return (
    <PageMain plain narrow>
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
      <section className="card-3d overflow-hidden rounded-[22px] border border-line bg-white">
        <div className="hero-road relative flex h-40 items-center justify-center sm:h-52">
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
          <span className="absolute inset-0 bg-navy/35" aria-hidden="true" />
          <span className="relative text-6xl font-black text-white/90">
            {shop.shopName.slice(0, 1)}
          </span>
        </div>
        <div className="flex flex-col gap-2 p-5">
          <p className="inline-flex items-center gap-1 text-xs font-extrabold tracking-wide text-ok">
            <Icon name="shield" className="size-4" />
            VERIFIED DEALER
          </p>
          <h1 className="text-3xl font-black tracking-tight text-navy">{shop.shopName}</h1>
          <p className="flex items-center gap-2 text-sm">
            <Rating count={shop.reviewCount} rating={shop.rating} />
          </p>
          <p className="text-sm leading-6 text-muted">
            A verified rental shop. The prices on each vehicle are the shop&apos;s rates.
            You pay the booking fee in the app and the rest, plus the refundable deposit,
            when you collect the vehicle.
          </p>
        </div>
      </section>
      {shop.pickupPoints.map((point) => (
        <section
          key={point.id}
          className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Icon name="pin" className="size-5 text-blue" />
            {point.name}
          </h2>
          <p className="text-base leading-7">{point.address}</p>
          <HourList hours={point.openingHours} />
        </section>
      ))}
      <nav className="flex flex-wrap gap-x-5" aria-label="Related pages">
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
      <nav
        className="flex rounded-t-[18px] border-b border-line bg-white px-2"
        aria-label="Vehicle type"
      >
        {kinds.map(([id, label]) => (
          <TabLink
            key={label}
            href={id ? `${path}?type=${id}` : path}
            current={(selected || "") === id}
          >
            {label}
          </TabLink>
        ))}
      </nav>
      {vehicles.length === 0 ? (
        <p className="text-base text-muted">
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
