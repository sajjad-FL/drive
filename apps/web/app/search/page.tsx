import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { ResultMap, type MapPoint } from "../../components/result-map";
import { SearchForm } from "../../components/search-form";
import { ResultCard } from "../../components/result-card";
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
  // On phones a finished search shows only the result list, like the app.
  // ?edit=1 brings the search card back.
  const editing = text(query.edit) === "1";
  const listMode = loaded != null && !editing;
  const phoneHide = listMode ? "max-md:hidden" : "";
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

  return (
    <div
      className={`relative left-1/2 -mt-6 -mb-10 w-screen -translate-x-1/2 sm:-mt-8 ${listMode ? "max-md:mt-0" : ""}`}
    >
      <div className={phoneHide}>
        <Hero town={town.name} cars={CARS_ENABLED} />
      </div>
      {listMode ? (
        <ResultsBar
          town={town.name}
          pickup={pickupWall}
          ret={returnWall}
          type={type}
          sort={sort}
          cars={CARS_ENABLED}
          link={{
            back: "/",
            edit: link({ edit: "1" }),
            types: ["", "car", "bike", "scooter"].map((value) => link({ type: value || null })),
            sorts: ["nearest", "price", "rating"].map((value) => link({ sort: value })),
          }}
        />
      ) : null}

      <div className="relative">
        <div className={phoneHide}>
          <Waves />
        </div>
        <div
          className={`relative mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pb-14 sm:px-6 lg:px-8 ${listMode ? "max-md:gap-6 max-md:pt-4" : ""}`}
        >
          <div className={`-mt-20 sm:-mt-24 ${phoneHide}`}>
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
                      className="inline-flex min-h-12 shrink-0 items-center rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white"
                    >
                      Clear filters
                    </Link>
                  ) : null}
                </div>
              ) : (
                <>
                  <h2 className="text-[0.9375rem] font-medium text-navy md:text-2xl md:font-extrabold">
                    {shown.length} {shown.length === 1 ? "vehicle" : "vehicles"} found
                  </h2>
                  <ResultMap points={points} />
                  <div className="grid gap-4 md:grid-cols-2">
                    {shown.map((vehicle) => (
                      <ResultCard
                        key={vehicle.id}
                        vehicle={vehicle}
                        dates={dates}
                        town={town.name}
                        near={Boolean(lat && lng)}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : null}

          <ul className={`mx-auto grid w-full max-w-[1270px] gap-4 md:grid-cols-3 ${phoneHide}`}>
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

          <section className={`flex flex-col gap-5 ${phoneHide}`}>
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">
                Popular Vehicle Types
              </h2>
              <Link
                href={browse()}
                className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold text-blue hover:text-ink"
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
    <section className="relative isolate overflow-hidden bg-[#1d2935] md:bg-[#163821]">
      {/* Phones: the road photo across the top, fading into the dark panel. */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[15.625rem] md:hidden">
        <Image
          src="/art/pack/hero-road-suv-phone.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[60%_40%]"
        />
        <div className="absolute inset-0 bg-linear-to-b from-transparent via-[#1d2935]/30 to-[#1d2935]" />
      </div>
      {/* Wider screens: forest texture on the left, under the copy. */}
      <Image
        src="/art/road-photo-wide.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 hidden scale-110 object-cover object-left opacity-70 blur-[2px] md:block"
      />
      <div className="find-hero-photo absolute inset-y-0 right-0 -z-10 hidden w-[62%] md:block">
        <Image
          src="/art/pack/hero-road-suv.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 768px) 62vw, 100vw"
          className="object-cover object-[60%_50%]"
        />
      </div>
      <div className="absolute inset-0 -z-10 hidden bg-linear-to-r from-[#0b2214]/85 via-[#0b2214]/45 to-transparent md:block" />
      <div className="mx-auto w-full max-w-7xl px-5 pt-[9.375rem] pb-28 sm:px-6 md:pt-10 md:pb-36 lg:px-8">
        <h1 className="text-[2.5rem] leading-[1.05] font-black tracking-tight text-white italic sm:text-[3.75rem]">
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
        <p className="mt-4 max-w-xl text-[0.9375rem] leading-6 text-white/95 sm:mt-6 sm:text-xl sm:leading-8">
          Choose from trusted dealers in {town}.
          <br /> Book your {cars ? "car, bike or scooty" : "bike or scooty"} in
          just a few clicks.
        </p>
        <ul className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:flex sm:flex-wrap sm:gap-3">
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
    <li className="inline-flex items-center gap-2 text-[max(0.8125rem,12px)] leading-tight font-medium text-white sm:gap-2.5 sm:rounded-xl sm:bg-white/10 sm:py-1.5 sm:pr-4 sm:pl-1.5 sm:text-sm sm:font-semibold sm:backdrop-blur">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/12 text-[#7fdcff] sm:size-8 sm:rounded-lg sm:bg-white/15">
        {icon}
      </span>
      {children}
    </li>
  );
}

/** Phones, after a search: back, the trip in one line, edit, and quick filters. */
function ResultsBar({
  town,
  pickup,
  ret,
  type,
  sort,
  cars,
  link,
}: {
  town: string;
  pickup: string;
  ret: string;
  type: string;
  sort: string;
  cars: boolean;
  link: { back: string; edit: string; types: string[]; sorts: string[] };
}) {
  const days = tripDays(pickup, ret);
  const types = [
    { label: "All", value: "", href: link.types[0]!, icon: null },
    ...(cars ? [{ label: "Car", value: "car", href: link.types[1]!, icon: <CarGlyph /> }] : []),
    { label: "Bike", value: "bike", href: link.types[2]!, icon: <BikeGlyph /> },
    { label: "Scooty", value: "scooter", href: link.types[3]!, icon: <ScootyGlyph /> },
  ];
  const sorts = [
    { label: "Nearest", value: "nearest", href: link.sorts[0]!, icon: <PinGlyph /> },
    { label: "Price", value: "price", href: link.sorts[1]!, icon: null },
    { label: "Rating", value: "rating", href: link.sorts[2]!, icon: <StarGlyph /> },
  ];
  return (
    <div data-app-bar className="sticky top-0 z-20 bg-white shadow-[0_1px_0_#e3e8f0] md:hidden">
      <div className="flex items-center gap-2 px-2 pt-2 pb-1">
        <Link
          href={link.back}
          aria-label="Back to the home page"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-navy hover:bg-mist"
        >
          <BackGlyph />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-xl font-extrabold tracking-tight text-navy">Available Vehicles</h1>
          <p className="truncate text-sm text-navy/75">
            {town} · {dayMonth(pickup)} – {dayMonth(ret)}
            {days ? ` (${days} day${days === 1 ? "" : "s"})` : ""}
          </p>
        </div>
        <Link
          href={link.edit}
          aria-label="Change the search"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-navy hover:bg-mist"
        >
          <PencilGlyph />
        </Link>
      </div>
      <nav aria-label="Vehicle type" className="flex gap-2 overflow-x-auto px-4 pt-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {types.map((chip) => {
          const on = chip.value === type;
          return (
            <Link
              key={chip.label}
              href={chip.href}
              aria-current={on ? "true" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[max(0.8125rem,12px)] font-semibold ${
                on
                  ? "border-blue bg-blue text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.7)]"
                  : "border-[#dfe7f5] bg-white text-navy"
              }`}
            >
              {on && !chip.icon ? <CheckGlyph /> : chip.icon}
              {chip.label}
            </Link>
          );
        })}
      </nav>
      <nav aria-label="Sort" className="flex gap-2 overflow-x-auto px-4 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sorts.map((chip) => {
          const on = chip.value === sort;
          return (
            <Link
              key={chip.label}
              href={chip.href}
              aria-current={on ? "true" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[max(0.8125rem,12px)] font-semibold ${
                on ? "border-[#cfe0fd] bg-sky text-blue" : "border-[#dfe7f5] bg-white text-navy"
              }`}
            >
              {chip.icon}
              {chip.label}
              {chip.value === "price" ? <DownGlyph /> : null}
            </Link>
          );
        })}
        <Link
          href={link.edit}
          aria-label="More filters"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-[#dfe7f5] bg-white text-navy"
        >
          <FilterGlyph />
        </Link>
      </nav>
    </div>
  );
}

/** "2026-11-30T09:00" → "30 Nov". */
function dayMonth(wall: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(wall);
  if (!parts) return wall;
  const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])));
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

function tripDays(pickup: string, ret: string): number | null {
  const start = kolkataIso(pickup);
  const end = kolkataIso(ret);
  if (!start || !end) return null;
  const hours = (Date.parse(end) - Date.parse(start)) / 3_600_000;
  return hours > 0 ? Math.max(1, Math.round(hours / 24)) : null;
}

const BackGlyph = () => (
  <Svg size={26}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);
const PencilGlyph = () => (
  <Svg size={24}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" />
    <path d="m13.5 6.5 4 4" />
  </Svg>
);
const CheckGlyph = () => (
  <Svg size={18}>
    <path d="m5 12 5 5L20 7" />
  </Svg>
);
const CarGlyph = () => (
  <Svg size={18}>
    <path d="M5 16v-4l2-5h10l2 5v4" />
    <path d="M3.5 16h17v2.5h-17zM5 12h14" />
  </Svg>
);
const BikeGlyph = () => (
  <Svg size={18}>
    <circle cx="5.5" cy="16" r="3.5" />
    <circle cx="18.5" cy="16" r="3.5" />
    <path d="M9 16h4l3-6h-5l-2 6M14 6h3l1.5 4" />
  </Svg>
);
const ScootyGlyph = () => (
  <Svg size={18}>
    <circle cx="6" cy="17.5" r="2.5" />
    <circle cx="18" cy="17.5" r="2.5" />
    <path d="M8.5 17.5h6.5l-2-8h3l2.5 8M14 6h2.5" />
  </Svg>
);
const PinGlyph = () => (
  <Svg size={18}>
    <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </Svg>
);
const StarGlyph = () => (
  <Svg size={18}>
    <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 3 1-6.2L3 9.7l6.2-.9z" />
  </Svg>
);
const DownGlyph = () => (
  <Svg size={16}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);
const FilterGlyph = () => (
  <Svg size={20}>
    <path d="M4 5h16l-6 7.5V19l-4 1.5v-8Z" />
  </Svg>
);

/** Soft blue waves along both edges, behind the search card. */
function Waves() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[35rem] w-full"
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
      className={`group relative flex min-h-[9.375rem] items-center overflow-hidden rounded-[22px] bg-linear-to-br ${tone} p-6 shadow-[0_8px_28px_rgba(9,38,91,0.06)] transition-shadow hover:shadow-[0_16px_40px_rgba(9,38,91,0.14)]`}
    >
      <span className="relative z-10 flex max-w-[48%] flex-col">
        <span className="text-2xl font-extrabold text-navy">{title}</span>
        <span className="mt-2 text-[0.9375rem] leading-5 text-navy/85">{text}</span>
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
