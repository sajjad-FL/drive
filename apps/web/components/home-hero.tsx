import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { CARS_ENABLED } from "@drivekhom/shared";
import { loadFleet } from "../lib/catalog";
import { browseWindow, formatPaise, TOWNS, type Listing } from "../lib/listing";
import { kolkataWall } from "../lib/when";

const TOWN = TOWNS[0];

type Kind = "scooter" | "bike" | "car";

const KINDS: readonly { id: Kind; label: string }[] = [
  { id: "scooter", label: "Scooty" },
  { id: "bike", label: "Bike" },
  { id: "car", label: "Car" },
];

/** Hero search: vehicle type, pickup and return, straight to /search. */
export function HeroFinder({ pickup, ret }: { pickup?: string; ret?: string }) {
  return (
    <form
      action="/search"
      className="flex flex-col gap-3 rounded-[18px] bg-white p-3.5 text-navy shadow-xl shadow-navy-deep/20"
    >
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="sr-only">Vehicle type</legend>
        {KINDS.map((kind, index) => {
          const off = kind.id === "car" && !CARS_ENABLED;
          return (
            <label
              key={kind.id}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-2 text-sm font-bold ${
                off
                  ? "cursor-not-allowed border-line text-muted"
                  : "cursor-pointer border-line has-checked:border-blue has-checked:bg-sky has-checked:text-blue has-focus-visible:ring-2 has-focus-visible:ring-blue/40"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={kind.id}
                defaultChecked={index === 0}
                disabled={off}
                className="sr-only"
              />
              {kind.label}
              {off ? (
                <span className="rounded-full bg-mist px-1.5 py-0.5 text-[10px] font-extrabold text-muted">
                  Soon
                </span>
              ) : null}
            </label>
          );
        })}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 rounded-xl bg-mist px-3 py-2 text-[11px] font-extrabold tracking-wide text-muted">
          PICKUP
          <input
            type="datetime-local"
            name="pickup"
            defaultValue={pickup}
            required
            className="min-h-9! border-0! bg-transparent! p-0! text-sm! font-bold! shadow-none! tracking-normal text-navy"
          />
        </label>
        <label className="flex flex-col gap-1 rounded-xl bg-mist px-3 py-2 text-[11px] font-extrabold tracking-wide text-muted">
          RETURN
          <input
            type="datetime-local"
            name="return"
            defaultValue={ret}
            required
            className="min-h-9! border-0! bg-transparent! p-0! text-sm! font-bold! shadow-none! tracking-normal text-navy"
          />
        </label>
      </div>
      <button
        type="submit"
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-5 text-base font-extrabold text-white"
      >
        Find vehicles
      </button>
    </form>
  );
}

/** Hero search with tomorrow's window filled in. */
export async function HeroFinderWithDates() {
  const loaded = await loadFleet(TOWN.locality);
  if (loaded.status === "ok") {
    return (
      <HeroFinder
        pickup={kolkataWall(loaded.data.pickupAt)}
        ret={kolkataWall(loaded.data.returnAt)}
      />
    );
  }
  // The API is down, so there is no cached window: work out tomorrow per request.
  await connection();
  const window = browseWindow();
  return (
    <HeroFinder
      pickup={kolkataWall(window.pickupAt)}
      ret={kolkataWall(window.returnAt)}
    />
  );
}

/** Car, bike and scooty on the road, with two floating cards on wide screens. */
export function HeroArt() {
  return (
    <div className="relative m-3 overflow-hidden rounded-[20px] bg-[#e8f0fe] md:m-4 md:ml-0 md:min-h-[300px]">
      <Image
        src="/art/home-hero-1600.webp"
        alt="A car, a motorbike and a scooter on a city road"
        width={1600}
        height={600}
        sizes="(min-width: 64rem) 34rem, (min-width: 48rem) 50vw, 100vw"
        priority
        className="w-full md:absolute md:inset-x-0 md:bottom-0"
      />
      <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-navy md:top-4 md:left-4">
        <span className="size-2 rounded-full bg-ok" aria-hidden="true" />
        Verified shops in Kokrajhar
      </span>
      <div
        aria-hidden="true"
        className="absolute top-16 right-4 hidden items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[13px] shadow-xl shadow-navy/10 lg:flex"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-ok font-black text-white">
          ✓
        </span>
        <span>
          <b className="block">Booking confirmed</b>
          <small className="text-xs text-muted">Show the pickup code at the shop</small>
        </span>
      </div>
      <div
        aria-hidden="true"
        className="absolute top-36 left-4 hidden items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[13px] shadow-xl shadow-navy/10 lg:flex"
      >
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-sky font-black text-blue">
          ₹
        </span>
        <span>
          <b className="block">Pay the fee here</b>
          <small className="text-xs text-muted">Rent and deposit at pickup</small>
        </span>
      </div>
    </div>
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
    type: "scooter",
    title: "Scooty",
    body: "Easy rides around town",
    art: "/art/scooter-blue.webp",
    size: [290, 224],
    href: `/${TOWN.slug}/scooty-rental`,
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
    type: "car",
    title: "Car",
    body: "For family and luggage",
    art: "/art/car-blue.webp",
    size: [494, 270],
    href: "/search?type=car",
  },
] as const;

/** Scooty, bike and car tiles with the lowest real daily price. */
export async function VehicleTypes() {
  const loaded = await loadFleet(TOWN.locality);
  const vehicles = loaded.status === "ok" ? loaded.data.vehicles : [];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold">Choose a vehicle</h2>
      <ul className="grid gap-3 md:grid-cols-3">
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
                className="h-20 w-28 shrink-0 object-contain"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-extrabold">{tile.title}</span>
                <span className="text-sm text-muted">{tile.body}</span>
                {off ? (
                  <span className="mt-1 self-start rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
                    Coming soon
                  </span>
                ) : low != null ? (
                  <span className="mt-1 text-sm font-extrabold">
                    From {formatPaise(low)} / day
                  </span>
                ) : (
                  <span className="mt-1 text-sm text-muted">None free tomorrow</span>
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
                  className="card-3d flex h-full items-center gap-4 rounded-[20px] border border-line bg-white p-4 hover:border-sky-line"
                >
                  {inner}
                </Link>
              ) : (
                <div className="flex h-full items-center gap-4 rounded-[20px] border border-line bg-white p-4">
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
