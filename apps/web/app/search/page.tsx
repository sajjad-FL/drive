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
    href: link({ type: row.value || null }),
    on: row.value === type,
  }));
  const sorts = [
    { label: "Nearest", value: "nearest" },
    { label: "Lowest price", value: "price" },
    { label: "Rating", value: "rating" },
  ].map((row) => ({ ...row, href: link({ sort: row.value }), on: row.value === sort }));
  const clearHref = link({ q: null, type: null, min: null, max: null, km: null });
  const filters: FilterState = {
    params: link({}).split("?")[1] ?? "",
    clearHref,
    types,
    sorts,
    q,
    min,
    max,
  };
  const distances = shown.map((vehicle) => vehicle.distanceKm);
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
        <ResultsBar
          town={town.name}
          pickup={pickupWall}
          ret={returnWall}
          length={length}
          edit={link({ edit: "1" })}
          types={types}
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
              heading={<RangeCount distances={distances} town={town.name} />}
            />
            <div className="hidden items-center justify-between gap-4 lg:flex">
              <div>
                <h2 className="text-[1.375rem] font-extrabold tracking-tight">
                  <RangeCount distances={distances} town={town.name} />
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
              <p className="rounded-2xl border border-line bg-white p-5 text-base">
                {loaded.error}
              </p>
            ) : shown.length === 0 ? (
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
                    {q
                      ? `No “${q}” is free for those dates`
                      : "Nothing is free for those dates"}
                  </h2>
                  <p className="text-base text-muted">
                    {filtered
                      ? "Clear the filters to see every vehicle in " +
                        town.name +
                        ", or try other dates."
                      : "Try a later pickup or a shorter trip."}
                  </p>
                </div>
                {filtered ? (
                  <Link
                    href={clearHref}
                    className="inline-flex min-h-12 shrink-0 items-center rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white"
                  >
                    Clear filters
                  </Link>
                ) : null}
              </div>
            ) : (
              <>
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
                      <ChangeDates editHref={link({ edit: "1" })} />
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

/** Phones, after a search: back, the trip in one line, edit, and the vehicle types. */
function ResultsBar({
  town,
  pickup,
  ret,
  length,
  edit,
  types,
}: {
  town: string;
  pickup: string;
  ret: string;
  length: string;
  edit: string;
  types: FilterState["types"];
}) {
  return (
    <div
      data-app-bar
      className="sticky top-0 z-20 bg-white shadow-[0_1px_0_#e3e8f0] md:hidden"
    >
      <div className="flex items-center gap-1 px-2 pt-2">
        <Link
          href="/"
          aria-label="Back to the home page"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-navy hover:bg-mist"
        >
          <BackGlyph />
        </Link>
        <Link
          href={edit}
          aria-label={`Change the search: ${town}, ${dayMonth(pickup)} to ${dayMonth(ret)}`}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-[14px] border border-[#dfe7f5] px-3.5 py-1.5"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[0.9375rem] font-bold text-navy">{town}</span>
            <span className="truncate text-xs text-muted">
              {dayMonth(pickup)} – {dayMonth(ret)}
              {length ? ` · ${length}` : ""}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue">
            <PencilGlyph />
            Edit
          </span>
        </Link>
      </div>
      <nav
        aria-label="Vehicle type"
        className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {types.map((chip) => (
          <Link
            key={chip.label}
            href={chip.href}
            aria-current={chip.on ? "true" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center rounded-full! border px-4 text-sm font-semibold ${
              chip.on
                ? "border-blue bg-blue text-white"
                : "border-[#dfe7f5] bg-white text-navy"
            }`}
          >
            {chip.label === "All vehicles" ? "All" : chip.label}
          </Link>
        ))}
      </nav>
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
const PencilGlyph = () => (
  <Svg size={18}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" />
    <path d="m13.5 6.5 4 4" />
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
}): Promise<{ vehicles: Listing[]; error?: string }> {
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
    return { vehicles: [], error: "The server did not respond" };
  }
}

function text(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? "";
}
