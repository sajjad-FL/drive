import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { BookButton } from "../../../components/book-button";
import { JsonLd } from "../../../components/json-ld";
import { PageMain, TextLink } from "../../../components/page-main";
import { Icon } from "../../../components/brand";
import {
  HourList,
  PriceList,
  Rating,
  VehiclePhoto,
} from "../../../components/vehicle-card";
import { authed, signedIn } from "../../../lib/authed";
import { loadVehicle } from "../../../lib/catalog";
import {
  formatPaise,
  fuelLabel,
  idFromSlug,
  offerPrice,
  partnerPath,
  rentalKind,
  reviewLabel,
  townInAddress,
  vehiclePath,
} from "../../../lib/listing";
import { pageMeta } from "../../../lib/seo";
import { breadcrumbList, graph, vehicleNode } from "../../../lib/structured";
import { readQuote } from "../../../lib/trip-view";
import { kolkataIso } from "../../../lib/when";
import Image from "next/image";
import Link from "next/link";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const id = idFromSlug(slug);
  const path = `/vehicles/${slug}`;
  if (!id) {
    return pageMeta({
      title: "Page not found",
      description: "That vehicle is not listed.",
      path,
      index: false,
    });
  }
  const loaded = await loadVehicle(id);
  if (loaded.status !== "ok") {
    return pageMeta({
      title: "Page not found",
      description: "That vehicle is not listed.",
      path,
      index: false,
    });
  }
  const vehicle = loaded.data;
  return pageMeta({
    title: `${vehicle.brand} ${vehicle.model}`,
    description: `${vehicle.brand} ${vehicle.model} from ${vehicle.partner.shopName} at ${offerPrice(vehicle.pricePerDayPaise)} INR a day. ${reviewLabel(vehicle.reviewCount, vehicle.rating)}.`,
    path: vehiclePath(vehicle),
    image: vehicle.photos[0]?.url,
  });
}

export default function VehiclePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pickup?: string; return?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto w-full max-w-lg px-4 py-8 text-lg">Loading this vehicle…</p>
      }
    >
      <Vehicle params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Vehicle({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pickup?: string; return?: string }>;
}) {
  const { slug } = await params;
  const dates = await searchParams;
  const id = idFromSlug(slug);
  if (!id) notFound();
  const loaded = await loadVehicle(id);
  if (loaded.status === "missing") notFound();
  if (loaded.status !== "ok") {
    return (
      <PageMain>
        <h1 className="text-4xl font-semibold tracking-tight text-navy">
          This vehicle could not be loaded
        </h1>
        <TextLink href="/">Back to the home page</TextLink>
      </PageMain>
    );
  }
  const vehicle = loaded.data;
  const canonical = vehiclePath(vehicle);
  if (canonical !== `/vehicles/${slug}`) permanentRedirect(canonical);

  const town = townInAddress(vehicle.pickupPoint.address);
  const rental = rentalKind(vehicle.type);

  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          vehicleNode(vehicle, canonical),
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            ...(town ? [{ name: town.name, path: `/${town.slug}` }] : []),
            ...(town && rental
              ? [
                  {
                    name: rental === "bike-rental" ? "Bikes" : "Scooties",
                    path: `/${town.slug}/${rental}`,
                  },
                ]
              : []),
            { name: `${vehicle.brand} ${vehicle.model}`, path: canonical },
          ]),
        ])}
      />
      <article className="card-3d flex flex-col gap-4 rounded-[22px] border border-line bg-white p-4 sm:p-5">
        <VehiclePhoto vehicle={vehicle} eager />
        {vehicle.photos.length > 1 ? (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {vehicle.photos.slice(1).map((photo) => (
              <Image
                key={photo.url}
                src={photo.url}
                alt=""
                width={320}
                height={213}
                sizes="8rem"
                quality={60}
                className="aspect-[3/2] w-32 shrink-0 rounded-xl object-cover"
              />
            ))}
          </div>
        ) : null}
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-black tracking-tight text-navy">
            {vehicle.brand} {vehicle.model}
          </h1>
          <p className="flex items-center gap-2 text-sm">
            <Rating count={vehicle.reviewCount} rating={vehicle.rating} />
          </p>
          <p className="text-2xl font-black">
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-base font-medium text-muted"> / day</span>
          </p>
        </div>
        <Link
          href={partnerPath(vehicle.partner)}
          className="flex items-center gap-3 rounded-2xl border border-line p-3 hover:border-sky-line"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-sky text-blue">
            <Icon name="store" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{vehicle.partner.shopName}</span>
            <span className="truncate text-sm text-muted">
              {vehicle.pickupPoint.address}
            </span>
          </span>
          <Icon name="chevron" className="size-5 text-muted" />
        </Link>

        <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Icon name="calendar" className="size-5 text-blue" />
            Select dates
          </h2>
          {dates.pickup && dates.return ? (
            <div className="flex items-center gap-2">
              <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2">
                <span className="text-xs font-bold text-muted">Pickup</span>
                <span className="text-sm font-bold">{dates.pickup.replace("T", " ")}</span>
              </p>
              <span aria-hidden="true" className="text-muted">
                →
              </span>
              <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2">
                <span className="text-xs font-bold text-muted">Return</span>
                <span className="text-sm font-bold">{dates.return.replace("T", " ")}</span>
              </p>
            </div>
          ) : (
            <TextLink href="/search">Choose dates</TextLink>
          )}
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
          <h2 className="text-base font-extrabold">Delivery type</h2>
          <div className="grid grid-cols-2 gap-2">
            <p className="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-line px-2 text-center text-sm font-semibold text-muted">
              Home delivery
              <span className="text-xs font-medium">In the app</span>
            </p>
            <p className="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-blue bg-sky px-2 text-center text-sm font-extrabold text-blue">
              <Icon name="store" />
              Pickup from dealer
            </p>
          </div>
          <p className="text-sm leading-6 text-muted">
            {vehicle.pickupPoint.name}. {vehicle.pickupPoint.address}. You pay the booking
            fee here. The rest of the rent and the refundable deposit are paid at the shop.
          </p>
          <a
            href={`drivekhom://vehicles/${vehicle.id}`}
            className="inline-flex min-h-11 items-center text-sm font-bold text-blue"
          >
            Open in the DriveKhom app for home delivery
          </a>
        </section>

        <Quote
          vehicleId={vehicle.id}
          path={canonical}
          pickup={dates.pickup}
          ret={dates.return}
        />
      </article>
      <section className="flex flex-col gap-1 rounded-[18px] border border-line bg-white p-5">
        <h2 className="text-lg font-extrabold">Rates</h2>
        <p className="text-sm leading-6 text-muted">
          {vehicle.registrationNumber} from {vehicle.partner.shopName}. The price is locked
          when you book.
        </p>
        <PriceList vehicle={vehicle} />
      </section>
      <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-5">
        <h2 className="text-lg font-extrabold">Ride rules</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-base leading-7 text-navy/80 marker:text-blue">
          <li>{fuelLabel(vehicle.fuelRule)}</li>
          <li>
            {vehicle.includedKmPerDay} km a day are included. Extra kilometres are{" "}
            {formatPaise(vehicle.extraKmRatePaise)} each, paid to the shop.
          </li>
          <li>
            A late return is {formatPaise(vehicle.lateFeePerHourPaise)} an hour, paid to
            the shop.
          </li>
          <li>
            Cancel well before pickup and the booking fee is refunded. Later, part of the
            fee is kept. The window and the share are shown before you pay.{" "}
            <TextLink href="/refunds">Refunds and cancellation</TextLink>
          </li>
        </ul>
      </section>
      <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-5">
        <h2 className="text-lg font-extrabold">Opening hours</h2>
        <HourList hours={vehicle.pickupPoint.openingHours} />
      </section>
      <nav className="flex flex-wrap gap-x-5" aria-label="Related pages">
        <TextLink href={partnerPath(vehicle.partner)}>
          {vehicle.partner.shopName}
        </TextLink>
        {town ? <TextLink href={`/${town.slug}`}>Rentals in {town.name}</TextLink> : null}
        {town && rental ? (
          <TextLink href={`/${town.slug}/${rental}`}>
            {rental === "bike-rental" ? "Bikes" : "Scooties"} in {town.name}
          </TextLink>
        ) : null}
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/login">Sign in with your phone</TextLink>
      </nav>
    </PageMain>
  );
}

async function Quote({
  vehicleId,
  path,
  pickup,
  ret,
}: {
  vehicleId: string;
  path: string;
  pickup?: string;
  ret?: string;
}) {
  const pickupAt = pickup ? kolkataIso(pickup) : null;
  const returnAt = ret ? kolkataIso(ret) : null;
  if (!pickupAt || !returnAt) {
    return <TextLink href="/search">Choose dates to see the fee</TextLink>;
  }
  const next = `${path}?pickup=${encodeURIComponent(pickup ?? "")}&return=${encodeURIComponent(ret ?? "")}`;
  if (!(await signedIn())) {
    return (
      <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
        <h2 className="text-base font-extrabold">Price for these dates</h2>
        <p className="text-sm leading-6 text-muted">
          Sign in to see the booking fee, what you pay the shop, and the deposit.
        </p>
        <TextLink href={`/login?next=${encodeURIComponent(next)}`}>
          Sign in to see the price
        </TextLink>
      </section>
    );
  }
  const result = await authed("/bookings/quote", "POST", {
    vehicleId,
    pickupAt,
    returnAt,
  });
  if (!result.ok) {
    return (
      <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
        <h2 className="text-base font-extrabold">Price for these dates</h2>
        <p className="text-lg leading-7">{result.error}</p>
        <TextLink href="/account/licence">Upload a driving licence</TextLink>
      </section>
    );
  }
  const price = readQuote(result.body);
  if (!price) {
    return <p className="text-lg">The price could not be read.</p>;
  }
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line p-4">
      <h2 className="text-base font-extrabold">Price details</h2>
      <ul className="flex flex-col gap-2 text-sm">
        {price.lines.map((line) => (
          <li key={line.code} className="flex items-baseline justify-between gap-4">
            <span>
              {line.label}
              <span className="block text-sm text-navy/70">{line.detail}</span>
            </span>
            <span className="font-bold">{formatPaise(line.paise)}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between rounded-2xl bg-sky px-4 py-3">
        <span className="font-bold">Pay now</span>
        <span className="text-2xl font-black">{formatPaise(price.payNowPaise)}</span>
      </p>
      <p className="flex justify-between text-sm text-muted">
        <span>Pay the shop at pickup</span>
        <span className="font-bold text-navy">{formatPaise(price.payAtPickupPaise)}</span>
      </p>
      <BookButton vehicleId={vehicleId} pickupAt={pickupAt} returnAt={returnAt} />
      <TextLink href="/account/licence">Upload a driving licence</TextLink>
    </section>
  );
}
