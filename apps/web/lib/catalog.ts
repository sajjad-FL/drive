import { cacheLife, cacheTag } from "next/cache";
import {
  browseWindow,
  readListing,
  readListings,
  readShop,
  type Listing,
  type Shop,
} from "./listing";
import { API_URL } from "./api-url";

export type Fleet = { vehicles: Listing[]; pickupAt: string; returnAt: string };

export type CatalogResult<T> =
  { status: "ok"; data: T } | { status: "missing" } | { status: "down" };

/** Five minutes: short enough that a blip is not stuck, long enough to prerender. */
const brief = { expire: 300, revalidate: 60, stale: 60 } as const;

export async function loadFleet(locality: string): Promise<CatalogResult<Fleet>> {
  "use cache";
  cacheTag("catalog", `town:${locality}`);
  const window = browseWindow();
  try {
    const url = new URL("/search", API_URL);
    url.searchParams.set("locality", locality);
    url.searchParams.set("pickupAt", window.pickupAt);
    url.searchParams.set("returnAt", window.returnAt);
    url.searchParams.set("sort", "price");
    const response = await fetch(url, { cache: "no-store" });
    if (response.status === 400) {
      cacheLife("hours");
      return {
        status: "ok",
        data: { vehicles: [], pickupAt: window.pickupAt, returnAt: window.returnAt },
      };
    }
    if (!response.ok) {
      cacheLife(brief);
      return { status: "down" };
    }
    const vehicles = readListings(await response.json());
    if (!vehicles) {
      cacheLife(brief);
      return { status: "down" };
    }
    cacheLife("hours");
    return {
      status: "ok",
      data: { vehicles, pickupAt: window.pickupAt, returnAt: window.returnAt },
    };
  } catch {
    cacheLife(brief);
    return { status: "down" };
  }
}

export async function loadVehicle(id: string): Promise<CatalogResult<Listing>> {
  "use cache";
  cacheTag("catalog", `vehicle:${id}`);
  const result = await fetchOne(new URL(`/vehicles/${id}`, API_URL), readListing);
  if (result.status === "down") cacheLife(brief);
  else cacheLife("hours");
  return result;
}

export async function loadShop(id: string): Promise<CatalogResult<Shop>> {
  "use cache";
  cacheTag("catalog", `partner:${id}`);
  const result = await fetchOne(new URL(`/partners/${id}`, API_URL), readShop);
  if (result.status === "down") cacheLife(brief);
  else cacheLife("hours");
  return result;
}

async function fetchOne<T>(
  url: URL,
  read: (body: unknown) => T | null,
): Promise<CatalogResult<T>> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (response.status === 404 || response.status === 400) return { status: "missing" };
    if (!response.ok) return { status: "down" };
    const data = read(await response.json());
    if (!data) return { status: "down" };
    return { status: "ok", data };
  } catch {
    return { status: "down" };
  }
}

/**
 * The shop's vehicles free for the next day (tomorrow 09:00 for 24 hours), the same window
 * the home page uses. Not cached: a booking changes it. Null when it cannot be checked, so
 * nothing is wrongly shown as booked.
 */
export async function loadFreeIds(
  shop: Pick<Shop, "id" | "pickupPoints">,
): Promise<{ ids: Set<string>; pickupAt: string; returnAt: string } | null> {
  const window = browseWindow();
  const points = shop.pickupPoints.filter(
    (point) => point.latitude != null && point.longitude != null,
  );
  if (points.length === 0) return null;
  try {
    const ids = new Set<string>();
    for (const point of points) {
      const url = new URL("/search", API_URL);
      url.searchParams.set("partnerId", shop.id);
      url.searchParams.set("latitude", String(point.latitude));
      url.searchParams.set("longitude", String(point.longitude));
      url.searchParams.set("pickupAt", window.pickupAt);
      url.searchParams.set("returnAt", window.returnAt);
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) return null;
      const vehicles = readListings(await response.json());
      if (!vehicles) return null;
      for (const vehicle of vehicles) ids.add(vehicle.id);
    }
    return { ids, ...window };
  } catch {
    return null;
  }
}
