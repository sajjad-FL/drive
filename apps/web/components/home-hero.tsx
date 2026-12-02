import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { CARS_ENABLED } from "@drivekhom/shared";
import { Icon } from "./brand";
import { BannerBadges, BannerGlyph, PhotoBanner } from "./photo-banner";
import { loadFleet } from "../lib/catalog";
import { browseWindow, formatPaise, TOWNS, type Listing } from "../lib/listing";
import { kolkataWall } from "../lib/when";

const TOWN = TOWNS[0];

/** Photo hero, as in the app: title, badges, and a search bar inside the banner. */
export function PhotoHero({ pickup, ret }: { pickup?: string; ret?: string }) {
  return (
    <PhotoBanner>
      <div className="flex flex-col gap-5 px-5 pt-[8.125rem] pb-6 sm:px-10 md:pt-14 md:pb-10">
        <div className="flex flex-col gap-3">
          <p className="text-xs font-bold tracking-[0.16em] text-[#9db9f5] uppercase">
            {TOWN.name} · Verified dealers
          </p>
          <h1 className="text-[2.25rem] leading-[1.05] font-black tracking-tight text-white italic sm:text-[3.375rem]">
            Book your{" "}
            <span className="bg-linear-to-r from-[#5fb0ff] to-[#2d7dff] bg-clip-text pr-1 text-transparent">
              {CARS_ENABLED ? "car, bike or scooty" : "bike or scooty"}
            </span>
          </h1>
          <p className="max-w-lg text-[0.9375rem] leading-6 text-white/90 sm:text-lg">
            From trusted dealers in {TOWN.name}. Pay the booking fee in the app and the
            rest at pickup.
          </p>
        </div>
        <BannerBadges
          items={[
            { icon: <BannerGlyph name="shield" />, label: "Trusted Dealers" },
            { icon: <BannerGlyph name="bolt" />, label: "Instant Booking" },
            { icon: <BannerGlyph name="rupee" />, label: "Best Prices" },
          ]}
        />
        <form
          action="/search"
          role="search"
          className="flex w-full max-w-2xl items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-navy shadow-[0_16px_40px_rgba(0,0,0,0.25)]"
        >
          <Icon name="search" className="size-5 shrink-0 text-blue" />
          <label className="sr-only" htmlFor="hero-q">
            Search by vehicle or dealer
          </label>
          <input
            id="hero-q"
            name="q"
            type="search"
            placeholder="Search by vehicle or dealer…"
            className="min-h-11! min-w-0 flex-1 border-0! bg-transparent! px-1! text-base shadow-none!"
          />
          {pickup ? <input type="hidden" name="pickup" value={pickup} /> : null}
          {ret ? <input type="hidden" name="return" value={ret} /> : null}
          <button
            type="submit"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-linear-to-r from-[#1a7bff] to-[#0a5ff0] px-5 text-[0.9375rem] font-bold text-white"
          >
            Find
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </form>
      </div>
    </PhotoBanner>
  );
}

/** The hero with tomorrow's window, so a search shows results straight away. */
export async function PhotoHeroWithDates() {
  const loaded = await loadFleet(TOWN.locality);
  if (loaded.status === "ok") {
    return (
      <PhotoHero
        pickup={kolkataWall(loaded.data.pickupAt)}
        ret={kolkataWall(loaded.data.returnAt)}
      />
    );
  }
  // The API is down, so there is no cached window: work out tomorrow per request.
  await connection();
  const window = browseWindow();
  return (
    <PhotoHero pickup={kolkataWall(window.pickupAt)} ret={kolkataWall(window.returnAt)} />
  );
}

function cheapest(vehicles: readonly Listing[], type: string): number | null {
  let low: number | null = null;
  for (const vehicle of vehicles) {
    if (vehicle.type !== type) continue;
    if (low == null || vehicle.pricePerDayPaise < low) low = vehicle.pricePerDayPaise;
  }
  return low;
}

const TILES = [
  {
    type: "car",
    title: "Cars",
    body: "Hatchback, sedan, SUV and more",
    art: "/art/pack/car-white-suv.webp",
    size: [495, 330],
    href: "/search?type=car",
    tone: "from-[#e4efff] to-[#f3f8ff]",
    button: "bg-blue",
  },
  {
    type: "bike",
    title: "Bikes",
    body: "Commuter, sports and more",
    art: "/art/pack/bike-blue.webp",
    size: [375, 345],
    href: `/${TOWN.slug}/bike-rental`,
    tone: "from-[#dff6ee] to-[#f1fbf7]",
    button: "bg-[#0f9a8a]",
  },
  {
    type: "scooter",
    title: "Scooty",
    body: "Easy rides around town",
    art: "/art/pack/scooty-blue.webp",
    size: [330, 345],
    href: `/${TOWN.slug}/scooty-rental`,
    tone: "from-[#e9e9fd] to-[#f5f5ff]",
    button: "bg-[#4f46e5]",
  },
] as const;

/** Car, bike and scooty cards with the lowest real daily price. */
export async function VehicleTypes() {
  const loaded = await loadFleet(TOWN.locality);
  const vehicles = loaded.status === "ok" ? loaded.data.vehicles : [];
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight">Choose a vehicle</h2>
        <Link
          href="/search"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-blue"
        >
          View all
          <Icon name="chevron" className="size-4" />
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {TILES.map((tile) => {
          const off = tile.type === "car" && !CARS_ENABLED;
          const low = off ? null : cheapest(vehicles, tile.type);
          const inner = (
            <>
              <span className="relative z-10 flex max-w-[55%] flex-col">
                <span className="text-xl font-extrabold text-navy">{tile.title}</span>
                <span className="mt-1 text-sm leading-5 text-navy/80">{tile.body}</span>
                <span className="mt-2 text-sm font-bold text-navy">
                  {off ? (
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-blue">
                      Coming soon
                    </span>
                  ) : low != null ? (
                    `From ${formatPaise(low)} / day`
                  ) : (
                    <span className="font-medium text-muted">None free tomorrow</span>
                  )}
                </span>
                {off ? null : (
                  <span
                    className={`mt-3 inline-flex size-9 items-center justify-center rounded-xl text-white ${tile.button}`}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </span>
                )}
              </span>
              <Image
                src={tile.art}
                alt=""
                width={tile.size[0]}
                height={tile.size[1]}
                sizes="12rem"
                className={`absolute right-2 bottom-1/2 h-auto w-[48%] max-w-52 translate-y-1/2 mix-blend-multiply transition-transform group-hover:scale-105 ${off ? "opacity-50 grayscale" : ""}`}
              />
            </>
          );
          const card = `group relative flex min-h-[9.375rem] h-full items-center overflow-hidden rounded-[22px] bg-linear-to-br p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] ${tile.tone}`;
          return (
            <li key={tile.type}>
              {off ? (
                <div className={card}>{inner}</div>
              ) : (
                <Link
                  href={tile.href}
                  className={`${card} hover:shadow-[0_16px_40px_rgba(9,38,91,0.14)]`}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
