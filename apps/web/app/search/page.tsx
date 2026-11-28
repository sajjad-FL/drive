import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { LocateButton, ResultMap, type MapPoint } from "../../components/result-map";
import { PageMain, TextLink } from "../../components/page-main";
import { VehicleCard } from "../../components/vehicle-card";
import { browseWindow, readListings, vehiclePath, type Listing } from "../../lib/listing";
import { pageMeta } from "../../lib/seo";
import { kolkataIso, kolkataWall, rupeesToPaise } from "../../lib/when";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

export const metadata: Metadata = pageMeta({
  title: "Find a vehicle",
  description: "Choose pickup and return, then filter scooters and bikes.",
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
  const type = text(query.type);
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
        type,
        sort,
        min,
        max,
        lat,
        lng,
      })
    : null;

  const dates = `pickup=${encodeURIComponent(pickupWall)}&return=${encodeURIComponent(returnWall)}`;
  const points: MapPoint[] = (loaded?.vehicles ?? []).flatMap((vehicle) => {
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

  return (
    <PageMain>
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Find a vehicle</h1>
      <p className="text-lg leading-8 text-navy/80">
        Choose the pickup and return first. Times are India time. Distance is from
        Kokrajhar unless you use your location.
      </p>
      <form
        className="grid gap-4 rounded-[18px] border border-line bg-white p-4 sm:grid-cols-2 sm:p-5"
        action="/search"
      >
        <label className="flex flex-col gap-1 text-lg">
          Pickup
          <input
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            type="datetime-local"
            name="pickup"
            defaultValue={pickupWall}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-lg">
          Return
          <input
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            type="datetime-local"
            name="return"
            defaultValue={returnWall}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-lg">
          Vehicle
          <select
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            name="type"
            defaultValue={type}
          >
            <option value="">Scooters and bikes</option>
            <option value="scooter">Scooty</option>
            <option value="bike">Bike</option>
            {CARS_ENABLED ? <option value="car">Car</option> : null}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-lg">
          Sort
          <select
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            name="sort"
            defaultValue={sort}
          >
            <option value="nearest">Nearest</option>
            <option value="price">Lowest daily price</option>
            <option value="rating">Rating</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-lg">
          Minimum a day, rupees
          <input
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            name="min"
            inputMode="decimal"
            defaultValue={min}
          />
        </label>
        <label className="flex flex-col gap-1 text-lg">
          Maximum a day, rupees
          <input
            className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg"
            name="max"
            inputMode="decimal"
            defaultValue={max}
          />
        </label>
        {lat && lng ? (
          <>
            <input type="hidden" name="lat" value={lat} />
            <input type="hidden" name="lng" value={lng} />
          </>
        ) : null}
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-blue px-5 text-sm font-semibold text-white sm:col-span-2"
          type="submit"
        >
          Show vehicles
        </button>
      </form>
      <LocateButton />
      {loaded?.error ? <p className="text-lg text-navy">{loaded.error}</p> : null}
      {loaded && !loaded.error && loaded.vehicles.length === 0 ? (
        <p className="text-lg leading-8 text-navy/80">Nothing is free for those dates.</p>
      ) : null}
      {loaded && loaded.vehicles.length > 0 ? (
        <>
          <ResultMap points={points} />
          <div className="grid gap-3 md:grid-cols-2">
            {loaded.vehicles.map((vehicle) => (
              <VehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                dates={dates}
                distanceFrom={lat && lng ? " away" : " from Kokrajhar"}
              />
            ))}
          </div>
        </>
      ) : null}
      <TextLink href="/">Towns with vehicles</TextLink>
    </PageMain>
  );
}

async function searchFleet(input: {
  pickup: string;
  return: string;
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
    url.searchParams.set("locality", "Kokrajhar");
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
