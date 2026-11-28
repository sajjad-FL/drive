import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { BookButton } from "../../../components/book-button";
import { JsonLd } from "../../../components/json-ld";
import { PageMain, TextLink } from "../../../components/page-main";
import { HourList, PriceList, VehiclePhoto } from "../../../components/vehicle-card";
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
    <PageMain>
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
      <article className="flex flex-col gap-4 rounded-3xl bg-white p-4 shadow-sm">
        <VehiclePhoto vehicle={vehicle} eager />
        {vehicle.photos.slice(1).map((photo) => (
          <Image
            key={photo.url}
            src={photo.url}
            alt=""
            width={960}
            height={640}
            sizes="(max-width: 32rem) 100vw, 32rem"
            quality={60}
            className="aspect-[3/2] w-full rounded-2xl object-cover"
          />
        ))}
        <h1 className="text-3xl font-semibold tracking-tight text-navy">
          {vehicle.brand} {vehicle.model}
        </h1>
        <p className="text-2xl font-semibold">
          {formatPaise(vehicle.pricePerDayPaise)}
          <span className="text-base font-medium text-navy/70"> / day</span>
        </p>
        <p className="text-base text-navy/70">
          {reviewLabel(vehicle.reviewCount, vehicle.rating)}
        </p>
        <a
          href={`drivekhom://vehicles/${vehicle.id}`}
          className="inline-flex min-h-12 items-center text-lg font-semibold text-blue"
        >
          Open in the DriveKhom app
        </a>
        <h2 className="text-lg font-semibold">Select dates</h2>
        {dates.pickup && dates.return ? (
          <p className="rounded-2xl border border-navy/15 px-4 py-3 text-lg">
            {dates.pickup.replace("T", " ")} – {dates.return.replace("T", " ")}
          </p>
        ) : (
          <TextLink href="/search">Choose dates</TextLink>
        )}
        <h2 className="text-lg font-semibold">Pickup</h2>
        <p className="inline-flex min-h-12 items-center self-start rounded-[10px] bg-blue px-4 font-semibold text-white">
          Pickup from the dealer
        </p>
        <p className="text-base leading-6 text-navy/80">
          {vehicle.pickupPoint.name}. {vehicle.pickupPoint.address}. You pay the booking
          fee in the app. The rest of the rent and the refundable deposit are paid here.
        </p>
        <Quote
          vehicleId={vehicle.id}
          path={canonical}
          pickup={dates.pickup}
          ret={dates.return}
        />
      </article>
      <p className="text-lg leading-8 text-navy/80">
        {vehicle.registrationNumber} from {vehicle.partner.shopName}. The price is locked
        when you book.
      </p>
      <PriceList vehicle={vehicle} />
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Rules</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-lg leading-7 text-navy/80">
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
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Opening hours</h2>
        <HourList hours={vehicle.pickupPoint.openingHours} />
      </section>
      <nav className="flex flex-col" aria-label="Related pages">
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
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Price for these dates</h2>
        <p className="text-lg leading-7 text-navy/80">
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
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Price for these dates</h2>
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
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Price for these dates</h2>
      <ul className="flex flex-col gap-2 text-base">
        {price.lines.map((line) => (
          <li key={line.code} className="flex items-baseline justify-between gap-4">
            <span>
              {line.label}
              <span className="block text-sm text-navy/70">{line.detail}</span>
            </span>
            <span className="font-semibold">{formatPaise(line.paise)}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between rounded-2xl bg-mist px-4 py-3 text-lg">
        <span>Pay now</span>
        <span className="text-2xl font-semibold">{formatPaise(price.payNowPaise)}</span>
      </p>
      <p className="text-base text-navy/80">
        At pickup {formatPaise(price.payAtPickupPaise)}
      </p>
      <BookButton vehicleId={vehicleId} pickupAt={pickupAt} returnAt={returnAt} />
      <TextLink href="/account/licence">Upload a driving licence</TextLink>
    </section>
  );
}
