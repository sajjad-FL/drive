import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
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
  TermRow,
} from "../../../components/vehicle-card";
import { ShareButton, VehicleGallery } from "../../../components/vehicle-gallery";
import { authed, signedIn } from "../../../lib/authed";
import { loadVehicle } from "../../../lib/catalog";
import {
  formatPaise,
  fuelLabel,
  idFromSlug,
  partnerPath,
  rentPaise,
  rentalKind,
  reviewLabel,
  townInAddress,
  vehiclePath,
} from "../../../lib/listing";
import { pageMeta } from "../../../lib/seo";
import { breadcrumbList, graph, vehicleNode } from "../../../lib/structured";
import { readQuote } from "../../../lib/trip-view";
import { kolkataIso, kolkataNow } from "../../../lib/when";
import { EditDatesButton, TripDates } from "../../../components/trip-dates";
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
  await connection();
  const quote = await loadQuote(vehicle.id, canonical, dates.pickup, dates.return);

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
          badge={
            <Link
              href={partnerPath(vehicle.partner)}
              aria-label={`${vehicle.partner.shopName}, verified dealer. See the shop`}
              className="flex min-h-11 items-center gap-2 rounded-full border border-white/60 bg-white/85 py-1.5 pr-3 pl-1.5 text-navy shadow-[0_8px_24px_-8px_rgba(9,38,91,0.45)] backdrop-blur-md hover:bg-white"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-blue">
                <Icon name="store" className="size-[1.1rem]" />
              </span>
              <span className="truncate text-sm font-extrabold">{vehicle.partner.shopName}</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 text-blue" fill="currentColor">
                <path d="m12 2 2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.8.9 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.8-.9-2.8 2.5-1.7.9-2.9 3 .2Zm-1.1 13.4 5.3-5.3-1.1-1.1-4.2 4.2-2-2-1.1 1.1Z" />
              </svg>
              <Icon name="chevron" className="size-4 shrink-0 text-navy/60" />
            </Link>
          }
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
            <Spec icon="lock">{formatPaise(vehicle.depositPaise)} advance</Spec>
          </ul>

        <TripDates
          key={`${dates.pickup ?? ""}|${dates.return ?? ""}`}
          path={canonical}
          pickup={quote.kind === "none" ? undefined : dates.pickup}
          ret={quote.kind === "none" ? undefined : dates.return}
          now={kolkataNow()}
          hours={vehicle.pickupPoint.openingHours}
        />

        <PickupCard point={vehicle.pickupPoint} />

        <div id="book" className="scroll-mt-20">
          <Quote quote={quote} vehicle={vehicle} />
        </div>
        </div>
      </article>
      <BookingSteps />
      <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-base font-extrabold tracking-tight text-navy">Rates</h2>
            <p className="truncate text-xs text-muted">From {vehicle.partner.shopName}</p>
          </div>
          <span className="shrink-0 rounded-md border border-line bg-mist px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-navy">
            {vehicle.registrationNumber}
          </span>
        </div>
        <PriceList vehicle={vehicle} />
        <p className="flex items-center justify-center gap-1 text-xs font-semibold text-ok">
          <Icon name="check" className="size-3.5 shrink-0" />
          The price is locked when you book.
        </p>
      </section>
      <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
            <Icon name="shield" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-lg font-extrabold tracking-tight text-navy">Terms and conditions</h2>
            <p className="text-sm leading-5 text-muted">
              Set by {vehicle.partner.shopName}. By booking you agree to them.
            </p>
          </div>
        </div>
        {vehicle.pickupPoint.rules.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[11px] font-extrabold tracking-[0.08em] text-muted uppercase">
              Shop rules
            </p>
            <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line px-3.5 py-3">
              {vehicle.pickupPoint.rules.map((rule) => (
                <TermRow key={rule} icon="check" tone="green">
                  {rule}
                </TermRow>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="flex flex-col gap-2.5">
          <p className="text-[11px] font-extrabold tracking-[0.08em] text-muted uppercase">
            Rent, fuel and returns
          </p>
          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line px-3.5 py-3">
            <TermRow icon="route">{fuelLabel(vehicle.fuelRule)}</TermRow>
            <TermRow icon="receipt">
              Rent is by the day ({formatPaise(vehicle.pricePerDayPaise)}) and the half day of 12
              hours ({formatPaise(vehicle.pricePerHalfDayPaise)}). Over 12 hours counts as a full
              day. There is no kilometre charge.
            </TermRow>
            <TermRow icon="clock">
              A late return is {formatPaise(vehicle.lateFeePerHourPaise)} an hour, paid to the
              shop.
            </TermRow>
            <TermRow icon="calendar">
              Plans changed? Cancel the booking from your trips so the shop knows. Any advance
              you paid is settled with the shop.
            </TermRow>
          </ul>
        </div>
      </section>
      {/* Room under the page as tall as the Book bar, so nothing hides under it. */}
      <div aria-hidden="true" className="h-[calc(8rem+env(safe-area-inset-bottom))] shrink-0 md:hidden" />
      <div className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex flex-col gap-1.5 rounded-[26px] border border-white/70 bg-white/80 p-2 shadow-[0_16px_40px_-12px_rgba(9,38,91,0.45)] backdrop-blur-xl backdrop-saturate-150 md:hidden">
        {quote.kind !== "none" && typeof dates.pickup === "string" && typeof dates.return === "string" ? (
          <EditDatesButton className="flex! min-h-9 w-full items-center gap-2 rounded-[18px]! bg-mist! px-3! text-left text-[max(0.8125rem,12px)] text-navy! hover:bg-sky!">
            <Icon name="calendar" className="size-4 shrink-0 text-blue" />
            <span className="min-w-0 flex-1 truncate font-semibold">
              {barWhen(dates.pickup)} → {barWhen(dates.return)}
              <span className="font-normal text-muted"> · {barLength(dates.pickup, dates.return)}</span>
            </span>
            <span className="shrink-0 font-bold text-blue">Change</span>
          </EditDatesButton>
        ) : null}
        <div className="flex items-center gap-3 pl-2">
          <BarPrice
            quote={quote}
            vehicle={vehicle}
            length={
              typeof dates.pickup === "string" && typeof dates.return === "string"
                ? barLength(dates.pickup, dates.return)
                : ""
            }
          />
          <BarAction quote={quote} vehicleId={vehicle.id} />
        </div>
      </div>
    </PageMain>
  );
}

type QuoteState =
  | { kind: "none" }
  | { kind: "signedOut"; next: string; pickupAt: string; returnAt: string }
  | { kind: "error"; error: string; pickupAt: string; returnAt: string }
  | {
      kind: "ok";
      pickupAt: string;
      returnAt: string;
      price: NonNullable<ReturnType<typeof readQuote>>;
    };

/** The price for the dates in the link, read once for the card and the phone's bar. */
async function loadQuote(
  vehicleId: string,
  path: string,
  pickup?: string,
  ret?: string,
): Promise<QuoteState> {
  const pickupAt = pickup ? kolkataIso(pickup) : null;
  const returnAt = ret ? kolkataIso(ret) : null;
  if (!pickupAt || !returnAt) return { kind: "none" };
  if (!(await signedIn())) {
    const next = `${path}?pickup=${encodeURIComponent(pickup ?? "")}&return=${encodeURIComponent(ret ?? "")}`;
    return { kind: "signedOut", next, pickupAt, returnAt };
  }
  const result = await authed("/bookings/quote", "POST", { vehicleId, pickupAt, returnAt });
  if (!result.ok) return { kind: "error", error: result.error, pickupAt, returnAt };
  const price = readQuote(result.body);
  if (!price) return { kind: "error", error: "The price could not be read.", pickupAt, returnAt };
  return { kind: "ok", pickupAt, returnAt, price };
}

const barButton =
  "flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-blue px-4 text-base font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)]";

/** "7 Dec, 9 AM" from an India wall time, "YYYY-MM-DDTHH:mm". */
function barWhen(wall: string): string {
  const day = new Date(`${wall.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const [h = 0, m = 0] = wall.slice(11, 16).split(":").map(Number);
  const time = `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
  return `${day}, ${time}`;
}

/** "1 day", "2 days 6 h", "12 h" between two wall times. */
function barLength(from: string, to: string): string {
  const hours = Math.round((Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / 3_600_000);
  if (!Number.isFinite(hours) || hours <= 0) return "";
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return [days ? `${days} day${days === 1 ? "" : "s"}` : "", rest ? `${rest} h` : ""].filter(Boolean).join(" ");
}

type Rates = { pricePerDayPaise: number; pricePerHalfDayPaise: number };

/**
 * Left of the phone's bar. With dates: the day rate times the length, the trip total under
 * it, and a status line. Without: the day rate.
 */
function BarPrice({
  quote,
  vehicle,
  length,
}: {
  quote: QuoteState;
  vehicle: Rates;
  /** "4 days", from the dates in the link. */
  length: string;
}) {
  const perDay = (
    <span className="text-[11px] font-semibold whitespace-nowrap text-muted">
      {formatPaise(vehicle.pricePerDayPaise)}/day{length ? ` × ${length}` : ""}
    </span>
  );
  if (quote.kind === "ok") {
    const { payNowPaise, payAtPickupPaise } = quote.price;
    return (
      <p className="flex shrink-0 flex-col">
        {perDay}
        <span className="text-xl leading-tight font-extrabold tracking-tight text-navy">
          {formatPaise(payNowPaise + payAtPickupPaise)}
          <span className="text-xs font-semibold text-muted"> total</span>
        </span>
        <span className={`text-[11px] font-bold ${payNowPaise > 0 ? "text-blue" : "text-ok"}`}>
          {payNowPaise > 0 ? `${formatPaise(payNowPaise)} now` : "Pay at pickup"}
        </span>
      </p>
    );
  }
  // No quote from the server (signed out, or the dates are taken): the rent for the whole
  // trip, worked out as the API does.
  const rent =
    quote.kind === "signedOut" || quote.kind === "error"
      ? rentPaise(vehicle, quote.pickupAt, quote.returnAt)
      : null;
  if (rent !== null) {
    return (
      <p className="flex shrink-0 flex-col">
        {perDay}
        <span className="text-xl leading-tight font-extrabold tracking-tight text-navy">
          {formatPaise(rent)}
          <span className="text-xs font-semibold text-muted"> total</span>
        </span>
        {quote.kind === "error" ? (
          <span className="text-[11px] font-bold text-[#b42318]">Not free these dates</span>
        ) : (
          <span className="flex items-center gap-1 text-[11px] font-bold text-ok">
            <Icon name="check" className="size-3" />
            Free to book
          </span>
        )}
      </p>
    );
  }
  return (
    <p className="flex shrink-0 flex-col">
      <span className="text-xl leading-tight font-extrabold tracking-tight text-navy">
        {formatPaise(vehicle.pricePerDayPaise)}
        <span className="text-xs font-semibold text-muted"> / day</span>
      </span>
      <span className="flex items-center gap-1 text-[11px] font-bold text-ok">
        <Icon name="check" className="size-3" />
        Free to book
      </span>
    </p>
  );
}

/** The one booking action on a phone. The card's own button shows from tablet up. */
function BarAction({ quote, vehicleId }: { quote: QuoteState; vehicleId: string }) {
  if (quote.kind === "ok") {
    return (
      <BookButton
        bar
        vehicleId={vehicleId}
        pickupAt={quote.pickupAt}
        returnAt={quote.returnAt}
        free={quote.price.payNowPaise === 0}
      />
    );
  }
  if (quote.kind === "signedOut") {
    return (
      <a href={`/login?next=${encodeURIComponent(quote.next)}`} className={barButton}>
        <Icon name="phone" className="size-[1.1rem]" />
        Sign in to book
        <Icon name="chevron" className="size-4 opacity-80" />
      </a>
    );
  }
  return (
    <EditDatesButton className={`${barButton} border-0!`}>
      <Icon name="calendar" className="size-5" />
      {quote.kind === "error" ? "Change dates" : "Choose dates"}
    </EditDatesButton>
  );
}

function Quote({ quote, vehicle }: { quote: QuoteState; vehicle: Rates & { id: string; depositPaise: number } }) {
  const vehicleId = vehicle.id;
  if (quote.kind === "none") {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-mist px-4 py-3 text-sm text-muted">
        <Icon name="calendar" className="size-4 shrink-0 text-blue" />
        Choose your dates above to see the price.
      </p>
    );
  }
  if (quote.kind === "signedOut") {
    const rent = rentPaise(vehicle, quote.pickupAt, quote.returnAt);
    return (
      <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
        <h2 className="text-base font-extrabold">Book these dates</h2>
        {rent !== null ? (
          <div className="flex flex-col gap-1 rounded-xl bg-sky px-4 py-3">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-bold">Rent for your trip</span>
              <span className="text-2xl font-black text-navy">{formatPaise(rent)}</span>
            </p>
            <p className="text-xs text-navy/75">
              {formatPaise(vehicle.pricePerDayPaise)} a day
              {vehicle.depositPaise > 0
                ? ` · includes ${formatPaise(vehicle.depositPaise)} advance, not refundable`
                : ""}
            </p>
          </div>
        ) : null}
        <p className="text-sm leading-6 text-muted">
          Sign in with your phone to book. You come straight back here to see the booking
          price and what you pay the shop at handover.
        </p>
        <a
          href={`/login?next=${encodeURIComponent(quote.next)}`}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white hover:bg-ink max-md:hidden"
        >
          Sign in to book
        </a>
      </section>
    );
  }
  if (quote.kind === "error") {
    const rent = rentPaise(vehicle, quote.pickupAt, quote.returnAt);
    return (
      <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
        <h2 className="text-base font-extrabold">Price for these dates</h2>
        {rent !== null ? (
          <div className="flex flex-col gap-1 rounded-xl bg-mist px-4 py-3">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-bold">Rent for your trip</span>
              <span className="text-2xl font-black text-navy">{formatPaise(rent)}</span>
            </p>
            <p className="text-xs text-navy/75">
              {formatPaise(vehicle.pricePerDayPaise)} a day
              {vehicle.depositPaise > 0
                ? ` · includes ${formatPaise(vehicle.depositPaise)} advance, not refundable`
                : ""}
            </p>
          </div>
        ) : null}
        <p role="alert" className="flex items-start gap-2 text-sm font-semibold text-[#b42318]">
          <Icon name="calendar" className="mt-0.5 size-4 shrink-0" />
          <span>
            {quote.error === "That time is no longer available"
              ? "This vehicle is already booked for some of these dates. Change your dates to book it."
              : quote.error}
          </span>
        </p>
      </section>
    );
  }
  const { price, pickupAt, returnAt } = quote;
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
            <span>Pay the shop at handover</span>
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
      <div className="max-md:hidden">
        <BookButton
          vehicleId={vehicleId}
          pickupAt={pickupAt}
          returnAt={returnAt}
          free={price.payNowPaise === 0}
        />
      </div>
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

