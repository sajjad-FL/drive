import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import {
  ChangeDates,
  FilterPanel,
  FilterSheet,
  type FilterState,
} from "../../components/result-filters";
import {
  InRange,
  RangeCount,
  RangeNote,
  RangeProvider,
} from "../../components/result-range";
import { ResultsLoader } from "../../components/loader";
import { RetryButton } from "../../components/retry-button";
import { DealerRow, dealersFrom } from "../../components/dealer-row";
import { PhoneResultsBar } from "../../components/results-bar";
import { TripSearch } from "../../components/search-form";
import { ART } from "../../components/result-card";
import { ResultRow } from "../../components/result-row";
import {
  browseWindow,
  readListings,
  rentPaise,
  TOWNS,
  type Listing,
  type Town,
} from "../../lib/listing";
import { pageMeta } from "../../lib/seo";
import { kolkataIso, kolkataWall, rupeesToPaise } from "../../lib/when";
import { API_URL } from "../../lib/api-url";
import { KM_MAX, KM_MIN, PRICE_MAX } from "../../lib/search-limits";

export const metadata: Metadata = pageMeta({
  title: "Find a vehicle",
  description: "Choose pickup and return, then filter cars, scooters and bikes.",
  path: "/search",
  index: false,
});

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ResultsLoader />}>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  await connection();
  const fallback = browseWindow();
  const pickupWall = text(query.pickup) || kolkataWall(fallback.pickupAt);
  const returnWall = text(query.return) || kolkataWall(fallback.returnAt);
  const town: Town = TOWNS.find((row) => row.slug === text(query.town)) ?? TOWNS[0];
  const type = text(query.type);
  // The Dealers tab lists the shops behind the free vehicles instead of the vehicles.
  const dealersView = text(query.view) === "dealers";
  const q = text(query.q).trim();
  const sort = text(query.sort) || "nearest";
  // Either end of a slider means no limit.
  const min = Number(text(query.min)) === 0 ? "" : text(query.min);
  const max = Number(text(query.max)) >= PRICE_MAX ? "" : text(query.max);
  const kmAsked = Number(text(query.km));
  const km =
    kmAsked > 0 ? Math.min(KM_MAX, Math.max(KM_MIN, Math.round(kmAsked))) : KM_MAX;
  const loaded = await searchFleet({
    pickup: pickupWall,
    return: returnWall,
    locality: town.locality,
    type,
    sort,
    min,
    max,
  });

  const needle = q.toLowerCase();
  // Distance is left to the slider, which hides and shows these as it moves.
  const shown = loaded.vehicles.filter((vehicle) =>
    `${vehicle.brand} ${vehicle.model} ${vehicle.partner.shopName}`
      .toLowerCase()
      .includes(needle),
  );

  const dates = `pickup=${encodeURIComponent(pickupWall)}&return=${encodeURIComponent(returnWall)}`;
  const filtered = Boolean(q || type || min || max);
  // Only the vehicle type narrows the search, so "Show all vehicles" is the way out.
  const onlyType = Boolean(type && !q && !min && !max);
  // Phones show the result list, like the app. ?edit=1 shows the search fields instead.
  const editing = text(query.edit) === "1";
  const link = (change: Record<string, string | null>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      const current = text(value);
      if (current && key !== "edit") params.set(key, current);
    }
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return `/search?${params.toString()}`;
  };

  const types = [
    { label: "All vehicles", value: "" },
    { label: "Scooty", value: "scooter" },
    { label: "Bike", value: "bike" },
    ...(CARS_ENABLED ? [{ label: "Car", value: "car" }] : []),
  ].map((row) => ({
    ...row,
    art: ART[row.value]?.src,
    href: link({ type: row.value || null, view: null }),
    on: !dealersView && row.value === type,
  }));
  const dealersTab = {
    label: "Dealers",
    href: link({ type: null, view: "dealers" }),
    on: dealersView,
  };
  const tabs = [
    ...types.map((row) => ({
      label: row.value ? row.label : "All",
      href: row.href,
      on: row.on,
    })),
    { ...dealersTab, dealers: true },
  ];
  const sorts = [
    { label: "Closest", value: "nearest" },
    { label: "Lowest price", value: "price" },
    { label: "Top rated", value: "rating" },
  ].map((row) => ({ ...row, href: link({ sort: row.value }), on: row.value === sort }));
  const clearHref = link({ q: null, type: null, min: null, max: null, km: null });
  const tags = [
    ...(min || max
      ? [
          {
            label: min && max ? `₹${min} – ₹${max}` : min ? `₹${min}+` : `Up to ₹${max}`,
            href: link({ min: null, max: null }),
          },
        ]
      : []),
    ...(km < KM_MAX ? [{ label: `Within ${km} km`, href: link({ km: null }) }] : []),
    ...(q ? [{ label: `“${q}”`, href: link({ q: null }) }] : []),
  ];
  const active = (min || max ? 1 : 0) + (km < KM_MAX ? 1 : 0);
  const filters: FilterState = {
    params: link({}).split("?")[1] ?? "",
    clearHref,
    types: [...types, { ...dealersTab, art: undefined }],
    sorts,
    q,
    min,
    max,
  };
  const dealers = dealersFrom(dealersView ? loaded.vehicles : shown).filter(
    (dealer) => !dealersView || dealer.shopName.toLowerCase().includes(needle),
  );
  // A name search also shows the shops whose name matches, above the vehicles.
  const matchedDealers =
    q && !dealersView
      ? dealersFrom(loaded.vehicles).filter((dealer) =>
          dealer.shopName.toLowerCase().includes(needle),
        )
      : [];
  const distances = dealersView
    ? dealers.map((dealer) => dealer.distanceKm)
    : shown.map((vehicle) => vehicle.distanceKm);
  const noun = dealersView ? "dealer" : "vehicle";
  const nothing = dealersView ? dealers.length === 0 : shown.length === 0;
  const pickupAt = kolkataIso(pickupWall);
  const returnAt = kolkataIso(returnWall);
  const length = tripLength(pickupWall, returnWall);

  return (
    <div
      className={`relative -mt-6 ml-[calc(50%-50vw)] w-screen sm:-mt-8 ${editing ? "" : "max-md:mt-0"}`}
    >
      {editing ? (
        <Link
          href={link({})}
          className="mx-4 mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-blue md:hidden"
        >
          <BackGlyph />
          Back to the vehicles
        </Link>
      ) : (
        <PhoneResultsBar
          q={q}
          params={link({}).split("?")[1] ?? ""}
          town={{ slug: town.slug, name: town.name }}
          towns={TOWNS}
          pickup={pickupWall}
          ret={returnWall}
          tabs={tabs}
          active={active}
        />
      )}

      <h1 className="sr-only">Available vehicles</h1>
      <div
        className={`border-line md:border-b md:bg-white ${editing ? "" : "max-md:hidden"}`}
      >
        <div className="mx-auto w-full max-w-7xl px-4 py-3.5 sm:px-6 lg:px-8">
          <TripSearch
            // Start again from the URL after each search.
            key={`${pickupWall}|${returnWall}|${town.slug}|${q}`}
            q={q}
            town={town.slug}
            towns={TOWNS}
            pickup={pickupWall}
            return={returnWall}
            keep={{
              type,
              sort: text(query.sort),
              min,
              max,
              km: km < KM_MAX ? String(km) : "",
            }}
          />
        </div>
      </div>

      <div
        className={`mx-auto grid w-full max-w-7xl items-start gap-5 px-4 pt-3 pb-16 sm:px-6 md:pt-6 md:pb-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:px-8 ${editing ? "max-md:hidden" : ""}`}
      >
        <RangeProvider km={km}>
          <FilterPanel {...filters} />
          <section id="results" className="flex min-w-0 flex-col gap-3 md:gap-4">
            <FilterSheet
              {...filters}
              distances={distances}
              km={km}
              unavailable={Boolean(loaded.error)}
              tags={tags}
              noun={noun}
              tabs={tabs}
              heading={
                loaded.error ? (
                  `${dealersView ? "Dealers" : "Vehicles"} in ${town.name}`
                ) : (
                  <RangeCount distances={distances} town={town.name} noun={noun} />
                )
              }
            />
            <div className="hidden items-center justify-between gap-4 lg:flex">
              <div>
                <h2 className="text-[1.375rem] font-extrabold tracking-tight">
                  <RangeCount distances={distances} town={town.name} noun={noun} />
                </h2>
                <p className="text-sm text-muted">
                  Available {weekDay(pickupWall)} to {weekDay(returnWall)}
                </p>
              </div>
              <nav
                aria-label="Sort by"
                className="flex rounded-[14px] border border-line bg-white p-1"
              >
                {sorts.map((row) => (
                  <Link
                    key={row.label}
                    href={row.href}
                    scroll={false}
                    aria-current={row.on ? "true" : undefined}
                    className={`inline-flex min-h-9 items-center rounded-[10px] px-3.5 text-sm font-semibold whitespace-nowrap ${
                      row.on ? "bg-sky text-blue" : "text-muted hover:text-navy"
                    }`}
                  >
                    {row.label}
                  </Link>
                ))}
              </nav>
            </div>
            {loaded.error ? (
              <div
                role="alert"
                className="relative flex flex-col items-center gap-5 overflow-hidden rounded-[24px] border border-line bg-white px-6 py-9 text-center shadow-[0_14px_40px_-14px_rgba(9,38,91,0.14)]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-[#fff7e6]/70 to-transparent"
                />
                <span className="relative flex size-16 items-center justify-center rounded-2xl bg-linear-to-br from-[#fff7e6] to-[#ffedd5] text-[#b45309] ring-4 ring-[#fff4dc]/70">
                  <Svg size={28}>
                    {loaded.offline ? (
                      <>
                        <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0" />
                        <circle cx="12" cy="19" r="1" />
                      </>
                    ) : (
                      <>
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7.5v5.5M12 16.5h.01" />
                      </>
                    )}
                  </Svg>
                </span>
                <div className="relative flex max-w-sm flex-col items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff4dc] px-3 py-1 text-xs font-bold tracking-wide text-[#92400e] uppercase">
                    <span className="size-1.5 rounded-full bg-[#d97706]" />
                    {loaded.offline ? "Connection issue" : "Search error"}
                  </span>
                  <h2 className="text-xl font-extrabold text-navy sm:text-2xl">
                    {loaded.offline
                      ? "We couldn\u2019t reach the server"
                      : "This search did not work"}
                  </h2>
                  <p className="text-[0.9375rem] leading-6 text-muted">
                    {loaded.offline
                      ? "Check your internet connection or try again in a moment."
                      : `${loaded.error}. Change the dates or clear the filters and search again.`}
                  </p>
                </div>
                <div className="relative flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
                  {loaded.offline ? <RetryButton /> : null}
                  <Link
                    href={loaded.offline ? link({ edit: "1" }) : clearHref}
                    className={`inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl px-5 text-[0.9375rem] font-bold transition ${
                      loaded.offline
                        ? "border border-[#dfe7f5] bg-mist text-navy hover:border-blue/40 hover:text-blue"
                        : "bg-blue text-white hover:brightness-110"
                    }`}
                  >
                    {loaded.offline ? "Change search" : "Clear filters"}
                  </Link>
                </div>
              </div>
            ) : nothing ? (
              <div className="flex flex-col items-center gap-5 rounded-[24px] border border-line bg-white p-6 text-center shadow-[0_8px_28px_rgba(9,38,91,0.08)] sm:flex-row sm:p-8 sm:text-left">
                <Image
                  src="/art/pack/no-availability.webp"
                  alt=""
                  width={110}
                  height={100}
                  className="shrink-0"
                />
                <div className="flex flex-1 flex-col gap-1">
                  <h2 className="text-xl font-extrabold">
                    {dealersView && q
                      ? `No dealer called “${q}” has a free vehicle`
                      : dealersView
                        ? "No dealer has a free vehicle for those dates"
                        : q
                          ? `No “${q}” is free for those dates`
                          : TYPE_PLURAL[type]
                            ? `No ${TYPE_PLURAL[type]} are free for those dates`
                            : "Nothing is free for those dates"}
                  </h2>
                  <p className="text-base text-muted">
                    {onlyType
                      ? `Other vehicles may be free in ${town.name}, or try other dates.`
                      : filtered
                        ? `Clear the filters to see every vehicle in ${town.name}, or try other dates.`
                        : "Try a later pickup or a shorter trip."}
                  </p>
                </div>
                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
                  {filtered ? (
                    <Link
                      href={onlyType ? link({ type: null }) : clearHref}
                      className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white"
                    >
                      {onlyType ? "Show all vehicles" : "Clear filters"}
                    </Link>
                  ) : null}
                  <ChangeDates
                    className={`inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-[0.9375rem] font-semibold md:hidden ${
                      filtered ? "bg-sky text-blue" : "bg-blue text-white"
                    }`}
                  />
                </div>
              </div>
            ) : dealersView ? (
              <>
                {dealers.map((dealer) => (
                  <InRange key={dealer.id} distance={dealer.distanceKm}>
                    <DealerRow dealer={dealer} />
                  </InRange>
                ))}
              </>
            ) : (
              <>
                {matchedDealers.length > 0 ? (
                  <>
                    <h3 className="mt-1 text-xs font-extrabold tracking-wider text-muted uppercase">
                      Dealers
                    </h3>
                    {matchedDealers.map((dealer) => (
                      <DealerRow key={dealer.id} dealer={dealer} />
                    ))}
                    <h3 className="mt-2 text-xs font-extrabold tracking-wider text-muted uppercase">
                      Vehicles · {shown.length}
                    </h3>
                  </>
                ) : null}
                {shown.map((vehicle) => (
                  <InRange key={vehicle.id} distance={vehicle.distanceKm}>
                    <ResultRow
                      vehicle={vehicle}
                      dates={dates}
                      town={town.name}
                      total={
                        pickupAt && returnAt
                          ? rentPaise(vehicle, pickupAt, returnAt)
                          : null
                      }
                      length={length}
                    />
                  </InRange>
                ))}
                <RangeNote
                  distances={distances}
                  few={
                    <div className="flex items-center gap-3.5 rounded-[20px] border-[1.5px] border-dashed border-sky-line bg-white/60 px-4 py-3.5">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-sky text-blue">
                        <CalendarGlyph />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-[0.9375rem] font-bold">
                          Want more choice?
                        </span>
                        <span className="text-[max(0.8125rem,12px)] text-muted">
                          Try other dates to see more vehicles.
                        </span>
                      </span>
                      <ChangeDates />
                    </div>
                  }
                />
              </>
            )}
          </section>
        </RangeProvider>
      </div>
    </div>
  );
}

/** "2026-11-30T09:00" → "30 Nov". */
function dayMonth(wall: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(wall);
  if (!parts) return wall;
  const date = new Date(
    Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])),
  );
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "2026-12-04T09:00" → "Fri, 4 Dec". */
function weekDay(wall: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(wall);
  if (!parts) return wall;
  const date = new Date(
    Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])),
  );
  return `${date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}, ${dayMonth(wall)}`;
}

/** "1 day", "2 days 3 h", or "" when the trip has no length. */
function tripLength(pickup: string, ret: string): string {
  const start = kolkataIso(pickup);
  const end = kolkataIso(ret);
  if (!start || !end) return "";
  const hours = Math.ceil((Date.parse(end) - Date.parse(start)) / 3_600_000);
  if (hours <= 0) return "";
  const days = Math.floor(hours / 24);
  return [
    days ? `${days} day${days === 1 ? "" : "s"}` : "",
    hours % 24 ? `${hours % 24} h` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const BackGlyph = () => (
  <Svg size={26}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);
const CalendarGlyph = () => (
  <Svg size={22}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
);
function Svg({ children, size = 26 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

async function searchFleet(input: {
  pickup: string;
  return: string;
  locality: string;
  type: string;
  sort: string;
  min: string;
  max: string;
}): Promise<{ vehicles: Listing[]; error?: string; offline?: boolean }> {
  const pickupAt = kolkataIso(input.pickup);
  const returnAt = kolkataIso(input.return);
  if (!pickupAt || !returnAt)
    return { vehicles: [], error: "Choose a pickup and a return" };
  const url = new URL("/search", API_URL);
  url.searchParams.set("pickupAt", pickupAt);
  url.searchParams.set("returnAt", returnAt);
  url.searchParams.set(
    "sort",
    input.sort === "price" || input.sort === "rating" ? input.sort : "nearest",
  );
  if (
    input.type === "scooter" ||
    input.type === "bike" ||
    (CARS_ENABLED && input.type === "car")
  ) {
    url.searchParams.set("type", input.type);
  }
  const minPaise = input.min ? rupeesToPaise(input.min) : null;
  const maxPaise = input.max ? rupeesToPaise(input.max) : null;
  if (input.min && minPaise == null)
    return { vehicles: [], error: "Minimum price is not a rupee amount" };
  if (input.max && maxPaise == null)
    return { vehicles: [], error: "Maximum price is not a rupee amount" };
  if (minPaise != null) url.searchParams.set("minPricePerDayPaise", String(minPaise));
  if (maxPaise != null) url.searchParams.set("maxPricePerDayPaise", String(maxPaise));
  url.searchParams.set("locality", input.locality);
  try {
    const response = await fetch(url, { cache: "no-store" });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : "Search failed";
      return { vehicles: [], error };
    }
    const vehicles = readListings(body);
    if (!vehicles) return { vehicles: [], error: "Search failed" };
    return { vehicles };
  } catch {
    return { vehicles: [], error: "The server did not respond", offline: true };
  }
}

/** Vehicle types as the empty state names them. */
const TYPE_PLURAL: Record<string, string> = {
  scooter: "scooties",
  bike: "bikes",
  car: "cars",
};

function text(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? "";
}
