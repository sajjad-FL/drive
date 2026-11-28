import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { CARS_ENABLED } from "@drivekhom/shared";
import { Icon } from "./brand";
import { loadFleet } from "../lib/catalog";
import { browseWindow, formatPaise, TOWNS, type Listing } from "../lib/listing";
import { kolkataWall } from "../lib/when";

const TOWN = TOWNS[0];

/** Photo hero, as in the app: title, subtitle, and a search bar inside the card. */
export function PhotoHero({ pickup, ret }: { pickup?: string; ret?: string }) {
  return (
    <section className="hero-photo relative flex min-h-[320px] flex-col overflow-hidden rounded-[28px] px-5 pt-8 pb-24 text-white sm:min-h-[420px] sm:px-10 sm:pt-14">
      <h1 className="text-[32px] leading-[1.15] font-bold tracking-tight [text-shadow:0_2px_10px_rgba(0,0,0,0.35)] sm:text-5xl">
        Book Your
        <br />
        {CARS_ENABLED ? "Car, Bike or Scooty" : "Bike or Scooty"}
      </h1>
      <p className="mt-2 text-base font-medium [text-shadow:0_1px_8px_rgba(0,0,0,0.4)] sm:text-lg">
        from Trusted Dealers in Kokrajhar
      </p>
      <form
        action="/search"
        role="search"
        className="absolute inset-x-4 bottom-5 flex items-center gap-2 rounded-2xl bg-white p-1.5 pl-4 text-navy shadow-xl shadow-black/20 sm:inset-x-10 sm:bottom-8 sm:max-w-2xl"
      >
        <Icon name="search" className="size-5 shrink-0 text-navy" />
        <label className="sr-only" htmlFor="hero-q">
          Search by vehicle or dealer
        </label>
        <input
          id="hero-q"
          name="q"
          type="search"
          placeholder="Search by vehicle or dealer…"
          className="min-h-11! min-w-0 flex-1 border-0! bg-transparent! px-1! shadow-none! text-base"
        />
        {pickup ? <input type="hidden" name="pickup" value={pickup} /> : null}
        {ret ? <input type="hidden" name="return" value={ret} /> : null}
        <button
          type="submit"
          className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-blue px-5 text-sm font-extrabold text-white"
        >
          Find
        </button>
      </form>
    </section>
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
    title: "Car",
    body: "For family and luggage",
    art: "/art/car-blue.webp",
    size: [494, 270],
    href: "/search?type=car",
  },
  {
    type: "bike",
    title: "Bike",
    body: "For longer trips",
    art: "/art/bike-classic.webp",
    size: [336, 224],
    href: `/${TOWN.slug}/bike-rental`,
  },
  {
    type: "scooter",
    title: "Scooty",
    body: "Easy rides around town",
    art: "/art/scooter-blue.webp",
    size: [290, 224],
    href: `/${TOWN.slug}/scooty-rental`,
  },
] as const;

/** Scooty, bike and car tiles with the lowest real daily price. */
export async function VehicleTypes() {
  const loaded = await loadFleet(TOWN.locality);
  const vehicles = loaded.status === "ok" ? loaded.data.vehicles : [];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold">Choose a vehicle</h2>
      <ul className="grid grid-cols-3 gap-2.5 md:gap-3">
        {TILES.map((tile) => {
          const off = tile.type === "car" && !CARS_ENABLED;
          const low = off ? null : cheapest(vehicles, tile.type);
          const inner = (
            <>
              <Image
                src={tile.art}
                alt=""
                width={tile.size[0]}
                height={tile.size[1]}
                sizes="7rem"
                className="h-12 w-full shrink-0 object-contain md:h-20 md:w-28"
              />
              <span className="flex flex-col items-center gap-0.5 md:items-start">
                <span className="text-sm font-extrabold md:text-base">{tile.title}</span>
                <span className="hidden text-sm text-muted md:block">{tile.body}</span>
                {off ? (
                  <span className="mt-1 rounded-full md:self-start bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
                    Coming soon
                  </span>
                ) : low != null ? (
                  <span className="mt-1 hidden text-sm font-extrabold md:block">
                    From {formatPaise(low)} / day
                  </span>
                ) : (
                  <span className="mt-1 hidden text-sm text-muted md:block">
                    None free tomorrow
                  </span>
                )}
              </span>
            </>
          );
          const href = off ? null : tile.href;
          return (
            <li key={tile.type}>
              {href ? (
                <Link
                  href={href}
                  className="card-3d flex h-full flex-col items-center gap-2 rounded-[18px] border border-line bg-white px-2 py-3 text-center hover:border-sky-line md:flex-row md:gap-4 md:p-4 md:text-left"
                >
                  {inner}
                </Link>
              ) : (
                <div className="flex h-full flex-col items-center gap-2 rounded-[18px] border border-line bg-white px-2 py-3 text-center md:flex-row md:gap-4 md:p-4 md:text-left">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
