import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { VehicleLoader } from "../../../components/loader";
import { BookButton } from "../../../components/book-button";
import { JsonLd } from "../../../components/json-ld";
import { PageMain, TextLink } from "../../../components/page-main";
import { Icon } from "../../../components/brand";
import {
  BookingSteps,
  PickupCard,
  PriceList,
} from "../../../components/vehicle-card";
import { ShareButton, VehicleGallery } from "../../../components/vehicle-gallery";
import { authed, signedIn } from "../../../lib/authed";
import { loadVehicle } from "../../../lib/catalog";
import {
  formatPaise,
  fuelLabel,
  idFromSlug,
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
  const town = townInAddress(vehicle.pickupPoint.address);
  return pageMeta({
    title: `Rent ${vehicle.brand} ${vehicle.model}${town ? ` in ${town.name}` : ""}, ${vehicle.partner.shopName}`,
    description: `Rent a ${vehicle.brand} ${vehicle.model}${town ? ` in ${town.name}` : ""} from ${vehicle.partner.shopName} at ${formatPaise(vehicle.pricePerDayPaise)} a day, or ${formatPaise(vehicle.pricePerHalfDayPaise)} for 12 hours.${vehicle.reviewCount > 0 ? ` Rated ${reviewLabel(vehicle.reviewCount, vehicle.rating)}.` : ""}`,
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
      fallback={<VehicleLoader />}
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
  const backHref =
    dates.pickup && dates.return
      ? `/search?pickup=${encodeURIComponent(dates.pickup)}&return=${encodeURIComponent(dates.return)}`
      : "/search";
  const rental = rentalKind(vehicle.type);

  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          vehicleNode(vehicle, canonical),
          breadcrumbList([
            { name: "Dwijo", path: "/" },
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
      <div
        data-app-bar
        data-hide-tabs
        className="sticky top-0 z-20 -mx-4 flex items-center gap-2 bg-white px-2 py-2 shadow-[0_1px_0_#e3e8f0] md:hidden"
      >
        <Link
          href={backHref}
          aria-label="Back to the results"
          className="inline-flex size-11 items-center justify-center rounded-xl text-navy hover:bg-mist"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-7"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </Link>
        <p className="flex-1 text-xl font-extrabold tracking-tight text-navy">Vehicle Details</p>
        <ShareButton title={`${vehicle.brand} ${vehicle.model}`} />
      </div>
      <article className="flex flex-col gap-4 max-md:-mx-4 max-md:-mt-5 md:card-3d md:rounded-[22px] md:border md:border-line md:bg-white md:p-5">
        <VehicleGallery
          photos={vehicle.photos}
          type={vehicle.type}
          name={`${vehicle.brand} ${vehicle.model}`}
        />
        <div className="flex flex-col gap-4 max-md:px-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 className="text-[1.625rem] leading-tight font-extrabold tracking-tight text-navy sm:text-3xl">
                {vehicle.brand} {vehicle.model}
              </h1>
              <p className="flex items-center gap-1.5 text-base">
                {vehicle.reviewCount > 0 && vehicle.rating != null ? (
                  <>
                    <span className="text-star">★</span>
                    <span className="font-bold">{vehicle.rating.toFixed(1)}</span>
                    <span className="text-navy/75">
                      ({vehicle.reviewCount} review{vehicle.reviewCount === 1 ? "" : "s"})
                    </span>
                  </>
                ) : (
                  <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-extrabold text-blue">
                    New
                  </span>
                )}
              </p>
            </div>
            <p className="flex shrink-0 flex-col items-center rounded-2xl bg-sky px-4 py-2 text-center">
              <span className="text-2xl font-extrabold text-blue">
                {formatPaise(vehicle.pricePerDayPaise)}
              </span>
              <span className="text-sm text-navy">per day</span>
            </p>
          </div>
          <ul className="grid grid-cols-4 divide-x divide-line border-y border-line py-3 text-[max(0.8125rem,12px)] text-navy">
            <Spec icon="kind">{KINDS[vehicle.type] ?? vehicle.type}</Spec>
            <Spec icon="fuel">{vehicle.fuelRule === "same_level" ? "Same fuel" : "Full tank"}</Spec>
            <Spec icon="road">{formatPaise(vehicle.pricePerHalfDayPaise)} / 12 h</Spec>
            <Spec icon="lock">{formatPaise(vehicle.depositPaise)} deposit</Spec>
          </ul>
          <Link
            href={partnerPath(vehicle.partner)}
            className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_8px_28px_rgba(9,38,91,0.06)] hover:border-sky-line"
          >
            <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
              <Icon name="store" className="size-8" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-lg font-extrabold text-navy">
                <span className="truncate">{vehicle.partner.shopName}</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-blue" fill="currentColor">
                  <path d="m12 2 2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.8.9 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.8-.9-2.8 2.5-1.7.9-2.9 3 .2Zm-1.1 13.4 5.3-5.3-1.1-1.1-4.2 4.2-2-2-1.1 1.1Z" />
                </svg>
              </span>
              <span className="text-sm text-navy/75">Verified dealer</span>
              <span className="flex items-center gap-1 truncate text-sm text-navy">
                <Icon name="pin" className="size-4 shrink-0" />
                <span className="truncate">{town ? `${town.name} · ` : ""}{vehicle.pickupPoint.name}</span>
              </span>
            </span>
            <Icon name="chevron" className="size-6 shrink-0 text-navy" />
          </Link>
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-extrabold tracking-tight text-navy">About this vehicle</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[0.9375rem] text-navy">
              <Check>Free to book</Check>
              <Check>No kilometre limit</Check>
              <Check>{vehicle.fuelRule === "same_level" ? "Same fuel level back" : "Full tank back"}</Check>
              <Check>Refundable deposit</Check>
            </ul>
          </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Icon name="calendar" className="size-5 text-blue" />
            Select dates
          </h2>
          {dates.pickup && dates.return ? (
            <>
              <div className="flex items-center gap-2">
                <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2">
                  <span className="text-xs font-bold text-muted">Pick-up</span>
                  <span className="text-sm font-bold">{wallDay(dates.pickup)}</span>
                  <span className="text-xs text-navy/75">{wallTime(dates.pickup)}</span>
                </p>
                <span className="flex shrink-0 flex-col items-center gap-0.5">
                  <span className="rounded-full bg-navy px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white">
                    {tripLength(dates.pickup, dates.return)}
                  </span>
                  <span aria-hidden="true" className="text-muted">
                    →
                  </span>
                </span>
                <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2 text-right">
                  <span className="text-xs font-bold text-muted">Return</span>
                  <span className="text-sm font-bold">{wallDay(dates.return)}</span>
                  <span className="text-xs text-navy/75">{wallTime(dates.return)}</span>
                </p>
              </div>
              <Link
                href={backHref}
                className="inline-flex min-h-11 w-fit items-center text-sm font-bold text-blue"
              >
                Change dates
              </Link>
            </>
          ) : (
            <TextLink href="/search">Choose dates</TextLink>
          )}
        </section>

        <PickupCard point={vehicle.pickupPoint} />
        <p className="-mt-2 text-sm leading-6 text-muted">
          Want it at your door?{" "}
          <a href={`drivekhom://vehicles/${vehicle.id}`} className="font-bold text-blue">
            Home delivery is in the Dwijo app
          </a>
        </p>

        <div id="book" className="scroll-mt-20">
          <Quote
            vehicleId={vehicle.id}
            path={canonical}
            pickup={dates.pickup}
            ret={dates.return}
          />
        </div>
        </div>
      </article>
      <BookingSteps />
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
            Rent is by the day ({formatPaise(vehicle.pricePerDayPaise)}) and the half day of 12
            hours ({formatPaise(vehicle.pricePerHalfDayPaise)}). Over 12 hours counts as a full
            day. There is no kilometre charge.
          </li>
          <li>
            A late return is {formatPaise(vehicle.lateFeePerHourPaise)} an hour, paid to
            the shop.
          </li>
          <li>
            Plans changed? Cancel the booking from your trips so the shop knows. Any advance
            you paid is settled with the shop.
          </li>
        </ul>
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
      {/* Room under the page as tall as the Book bar, so nothing hides under it. */}
      <div aria-hidden="true" className="h-[calc(4.75rem+env(safe-area-inset-bottom))] shrink-0 md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <p className="flex shrink-0 flex-col">
          <span className="text-lg leading-tight font-extrabold text-navy">
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-xs font-semibold text-muted"> / day</span>
          </span>
          <span className="text-xs text-muted">Free to book</span>
        </p>
        <a
          href={dates.pickup && dates.return ? "#book" : backHref}
          className="flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-blue text-base font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)]"
        >
          <Icon name="calendar" className="size-5" />
          {dates.pickup && dates.return ? "Book now" : "Choose dates"}
        </a>
      </div>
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
        <h2 className="text-base font-extrabold">Book these dates</h2>
        <p className="text-sm leading-6 text-muted">
          Sign in with your phone to book. You come straight back here to see the booking
          price, what you pay the shop, and the deposit.
        </p>
        <a
          href={`/login?next=${encodeURIComponent(next)}`}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white hover:bg-ink"
        >
          Sign in to book
        </a>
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
      {price.payNowPaise > 0 ? (
        <>
          <p className="flex items-baseline justify-between rounded-2xl bg-sky px-4 py-3">
            <span className="font-bold">Pay now</span>
            <span className="text-2xl font-black">{formatPaise(price.payNowPaise)}</span>
          </p>
          <p className="flex justify-between text-sm text-muted">
            <span>Pay the shop at pickup</span>
            <span className="font-bold text-navy">{formatPaise(price.payAtPickupPaise)}</span>
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-1 rounded-2xl bg-sky px-4 py-3">
          <p className="flex items-baseline justify-between">
            <span className="font-bold">Nothing to pay now</span>
            <span className="text-2xl font-black">{formatPaise(0)}</span>
          </p>
          <p className="text-sm leading-6 text-navy/80">
            We send your request to the shop. They call you to confirm and agree the price.
            They may ask for an advance to hold the vehicle.
          </p>
        </div>
      )}
      <BookButton
        vehicleId={vehicleId}
        pickupAt={pickupAt}
        returnAt={returnAt}
        free={price.payNowPaise === 0}
      />
      <p className="text-sm leading-6 text-muted">
        Bring your original driving licence. The shop checks it at pickup.
      </p>
    </section>
  );
}

const KINDS: Record<string, string> = { car: "Car", bike: "Bike", scooter: "Scooty" };

const SPEC_PATHS = {
  kind: (
    <>
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="18" cy="17" r="2.5" />
      <path d="M8.5 17h7l-2-8h3l2 8" />
    </>
  ),
  fuel: (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10" />
      <path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3" />
    </>
  ),
  road: <path d="M6 21 9 3M18 21 15 3M12 5v2M12 11v2M12 17v2" />,
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
} as const;

function Spec({ icon, children }: { icon: keyof typeof SPEC_PATHS; children: React.ReactNode }) {
  return (
    <li className="flex flex-col items-center justify-center gap-1 px-1 text-center sm:flex-row sm:gap-1.5">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {SPEC_PATHS[icon]}
      </svg>
      <span className="leading-tight">{children}</span>
    </li>
  );
}

function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="mt-0.5 size-5 shrink-0 text-[#16a34a]"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m5 12 5 5L20 7" />
      </svg>
      {children}
    </li>
  );
}

/** "2026-12-06T09:00" → "Sun, 6 Dec". The text is India wall time, so read it as UTC. */
function wallDay(wall: string): string {
  const [y, m, d] = wall.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return wall;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "2026-12-06T09:00" → "9:00 AM". */
function wallTime(wall: string): string {
  const [h = 0, m = 0] = wall.slice(11, 16).split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "1 day", "2 days 6 h", "8 h". */
function tripLength(pickup: string, ret: string): string {
  const from = kolkataIso(pickup);
  const to = kolkataIso(ret);
  if (!from || !to) return "";
  const hours = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 3_600_000));
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days === 0) return `${rest} h`;
  return `${days} ${days === 1 ? "day" : "days"}${rest ? ` ${rest} h` : ""}`;
}
