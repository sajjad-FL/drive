import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { ResultMap, type MapPoint } from "../../components/result-map";
import { SearchForm } from "../../components/search-form";
import { VehicleCard } from "../../components/vehicle-card";
import {
  browseWindow,
  readListings,
  TOWNS,
  vehiclePath,
  type Listing,
  type Town,
} from "../../lib/listing";
import { pageMeta } from "../../lib/seo";
import { kolkataIso, kolkataWall, rupeesToPaise } from "../../lib/when";
import { API_URL } from "../../lib/api-url";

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
    <Suspense
      fallback={<p className="mx-auto max-w-lg px-4 py-8 text-lg">Loading search…</p>}
    >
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
  const min = text(query.min);
  const max = text(query.max);
  const lat = text(query.lat);
  const lng = text(query.lng);
  const asked = text(query.pickup) !== "" && text(query.return) !== "";
  const loaded = asked
    ? await searchFleet({
        pickup: pickupWall,
        return: returnWall,
        locality: town.locality,
        type,
        sort,
        min,
        max,
        lat,
        lng,
      })
    : null;

  const needle = q.toLowerCase();
  const shown = (loaded?.vehicles ?? []).filter(
    (vehicle) =>
      !needle ||
      `${vehicle.brand} ${vehicle.model} ${vehicle.partner.shopName}`
        .toLowerCase()
        .includes(needle),
  );

  const dates = `pickup=${encodeURIComponent(pickupWall)}&return=${encodeURIComponent(returnWall)}`;
  const browse = (kind?: string) =>
    `/search?town=${town.slug}&${dates}${kind ? `&type=${kind}` : ""}#results`;
  const points: MapPoint[] = shown.flatMap((vehicle) => {
    const latitude = vehicle.pickupPoint.latitude;
    const longitude = vehicle.pickupPoint.longitude;
    if (latitude == null || longitude == null) return [];
    return [
      {
        lng: longitude,
        lat: latitude,
        title: `${vehicle.brand} ${vehicle.model}`,
        href: `${vehiclePath(vehicle)}?${dates}`,
      },
    ];
  });
  const filtered = Boolean(q || type || min || max);

  return (
    <div className="relative left-1/2 -mt-6 -mb-10 w-screen -translate-x-1/2 sm:-mt-8">
      <Hero town={town.name} cars={CARS_ENABLED} />

      <div className="relative">
        <Waves />
        <div className="relative mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pb-14 sm:px-6 lg:px-8">
          <div className="-mt-20 sm:-mt-24">
            <SearchForm
              q={q}
              town={town.slug}
              towns={TOWNS}
              pickup={pickupWall}
              return={returnWall}
              type={type}
              sort={sort}
              min={min}
              max={max}
              lat={lat}
              lng={lng}
              cars={CARS_ENABLED}
            />
          </div>

          {loaded ? (
            <section id="results" className="mx-auto flex w-full max-w-[1270px] scroll-mt-28 flex-col gap-4">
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
                      {q ? `No “${q}” is free for those dates` : "Nothing is free for those dates"}
                    </h2>
                    <p className="text-base text-muted">
                      {filtered
                        ? "Clear the filters to see every vehicle in " + town.name + ", or try other dates."
                        : "Try a later pickup or a shorter trip."}
                    </p>
                  </div>
                  {filtered ? (
                    <Link
                      href={browse()}
                      className="inline-flex min-h-12 shrink-0 items-center rounded-xl bg-blue px-5 text-[15px] font-semibold text-white"
                    >
                      Clear filters
                    </Link>
                  ) : null}
                </div>
              ) : (
                <>
                  <h2 className="text-2xl font-extrabold">
                    {shown.length} {shown.length === 1 ? "vehicle" : "vehicles"} found
                  </h2>
                  <ResultMap points={points} />
                  <div className="grid gap-3 md:grid-cols-2">
                    {shown.map((vehicle) => (
                      <VehicleCard
                        key={vehicle.id}
                        vehicle={vehicle}
                        dates={dates}
                        distanceFrom={lat && lng ? " away" : ` from ${town.name}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : null}

          <ul className="mx-auto grid w-full max-w-[1270px] gap-4 md:grid-cols-3">
            <Feature
              tone="bg-sky text-blue"
              title="Verified Dealers"
              text="Trusted and verified vehicle partners"
              icon={<ShieldIcon />}
            />
            <Feature
              tone="bg-[#e3f8f4] text-[#12b3a0]"
              title="Quick & Easy Booking"
              text="Book in minutes, drive with confidence"
              icon={<BoltIcon />}
            />
            <Feature
              tone="bg-[#e6f8ec] text-[#16a34a]"
              title="Transparent Pricing"
              text="No hidden charges, what you see is what you pay"
              icon={<RupeeIcon />}
            />
          </ul>

          <section className="flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">
                Popular Vehicle Types
              </h2>
              <Link
                href={browse()}
                className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-blue hover:text-ink"
              >
                View All Vehicles
                <ArrowIcon />
              </Link>
            </div>
            <div className={`grid gap-5 ${CARS_ENABLED ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
              {CARS_ENABLED ? (
                <TypeCard
                  href={browse("car")}
                  title="Cars"
                  text="Hatchback, Sedan, SUV and more"
                  image="/art/pack/car-white-suv.webp"
                  width={495}
                  height={330}
                  tone="from-[#e4efff] to-[#f3f8ff]"
                  button="bg-blue"
                />
              ) : null}
              <TypeCard
                href={browse("bike")}
                title="Bikes"
                text="Commuter, Sports and more"
                image="/art/pack/bike-blue.webp"
                width={375}
                height={345}
                tone="from-[#dff6ee] to-[#f1fbf7]"
                button="bg-[#0f9a8a]"
              />
              <TypeCard
                href={browse("scooter")}
                title="Scooty"
                text="Easy, Comfortable and City-ready"
                image="/art/pack/scooty-blue.webp"
                width={330}
                height={345}
                tone="from-[#e9e9fd] to-[#f5f5ff]"
                button="bg-[#4f46e5]"
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Hero({ town, cars }: { town: string; cars: boolean }) {
  return (
    <section className="relative isolate overflow-hidden bg-[#163821]">
      {/* Forest texture for the left side, under the copy. */}
      <Image
        src="/art/road-photo-wide.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 scale-110 object-cover object-left opacity-70 blur-[2px]"
      />
      <div className="find-hero-photo absolute inset-y-0 right-0 -z-10 w-full md:w-[62%]">
        <Image
          src="/art/pack/hero-road-suv.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 768px) 62vw, 100vw"
          className="object-cover object-[60%_50%]"
        />
      </div>
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#0b2214]/85 via-[#0b2214]/45 to-transparent" />
      <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-28 sm:px-6 sm:pt-10 sm:pb-36 lg:px-8">
        <h1 className="text-[42px] leading-[1.05] font-black tracking-tight text-white italic sm:text-[60px]">
          Find a{" "}
          <span className="relative inline-block bg-linear-to-r from-[#5fb0ff] to-[#2d7dff] bg-clip-text pr-1 text-transparent">
            Vehicle
            <svg
              aria-hidden="true"
              viewBox="0 0 220 16"
              className="absolute -bottom-2 left-[8%] w-[85%]"
              fill="none"
            >
              <path
                d="M3 12C60 3 150 1 217 7"
                stroke="#3d93ff"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-7 text-white/95 sm:text-xl sm:leading-8">
          Choose from trusted dealers in {town}.
          <br className="hidden sm:block" /> Book your {cars ? "car, bike or scooty" : "bike or scooty"} in
          just a few clicks.
        </p>
        <ul className="mt-6 flex flex-wrap gap-3">
          <Badge icon={<ShieldIcon size={18} />}>Trusted Dealers</Badge>
          <Badge icon={<BoltIcon size={18} />}>Instant Booking</Badge>
          <Badge icon={<RupeeIcon size={18} />}>Best Prices</Badge>
        </ul>
      </div>
    </section>
  );
}

function Badge({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2.5 rounded-xl bg-white/10 py-1.5 pr-4 pl-1.5 text-sm font-semibold text-white backdrop-blur">
      <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-[#7fdcff]">
        {icon}
      </span>
      {children}
    </li>
  );
}

/** Soft blue waves along both edges, behind the search card. */
function Waves() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[560px] w-full"
      viewBox="0 0 1440 560"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="wave-left" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bcd6ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#eaf2ff" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="wave-right" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9cbff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#eaf2ff" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <path d="M0 0h260C190 70 170 190 0 260Z" fill="url(#wave-left)" />
      <path d="M0 120C90 90 150 40 210 0h40C190 80 140 170 0 210Z" fill="#ffffff" opacity="0.5" />
      <path d="M1440 120c-60 40-80 150-70 260 6 70 40 130 70 180Z" fill="url(#wave-right)" />
      <path d="M1440 60c-110 80-140 230-90 420l90 80Z" fill="#cfe1ff" opacity="0.45" />
    </svg>
  );
}

function Feature({
  tone,
  title,
  text,
  icon,
}: {
  tone: string;
  title: string;
  text: string;
  icon: ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 rounded-2xl bg-white/70 px-5 py-4">
      <span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
        {icon}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-lg font-bold text-navy">{title}</span>
        <span className="text-sm text-navy/80">{text}</span>
      </span>
    </li>
  );
}

function TypeCard({
  href,
  title,
  text,
  image,
  width,
  height,
  tone,
  button,
}: {
  href: string;
  title: string;
  text: string;
  image: string;
  width: number;
  height: number;
  tone: string;
  button: string;
}) {
  return (
    <Link
      href={href}
      className={`group relative flex min-h-[150px] items-center overflow-hidden rounded-[22px] bg-linear-to-br ${tone} p-6 shadow-[0_8px_28px_rgba(9,38,91,0.06)] transition-shadow hover:shadow-[0_16px_40px_rgba(9,38,91,0.14)]`}
    >
      <span className="relative z-10 flex max-w-[48%] flex-col">
        <span className="text-2xl font-extrabold text-navy">{title}</span>
        <span className="mt-2 text-[15px] leading-5 text-navy/85">{text}</span>
        <span
          className={`mt-4 inline-flex size-10 items-center justify-center rounded-xl text-white ${button}`}
        >
          <ArrowIcon />
        </span>
      </span>
      <Image
        src={image}
        alt=""
        width={width}
        height={height}
        sizes="240px"
        className="absolute right-3 bottom-1/2 h-auto w-[52%] max-w-[240px] translate-y-1/2 mix-blend-multiply transition-transform group-hover:scale-105"
      />
    </Link>
  );
}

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

const ShieldIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 3 4.5 6v5.5c0 4.7 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.8 7.5-9.5V6Z" />
    <path d="m8.8 12 2.2 2.2 4.2-4.4" />
  </Svg>
);
const BoltIcon = ({ size }: { size?: number }) => (
  <svg aria-hidden="true" width={size ?? 26} height={size ?? 26} viewBox="0 0 24 24" fill="currentColor">
    <path d="M13.5 2 4.5 13.5h6L9.5 22l9-11.5h-6Z" />
  </svg>
);
const RupeeIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M6 4h12M6 9h12M9 4c5.5 0 5.5 10 0 10H6l8.5 7" />
  </Svg>
);
const ArrowIcon = () => (
  <Svg size={20}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

async function searchFleet(input: {
  pickup: string;
  return: string;
  locality: string;
  type: string;
  sort: string;
  min: string;
  max: string;
  lat: string;
  lng: string;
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
  const latitude = Number(input.lat);
  const longitude = Number(input.lng);
  if (input.lat && input.lng && Number.isFinite(latitude) && Number.isFinite(longitude)) {
    url.searchParams.set("latitude", String(latitude));
    url.searchParams.set("longitude", String(longitude));
  } else {
    url.searchParams.set("locality", input.locality);
  }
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
