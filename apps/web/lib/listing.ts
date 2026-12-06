import { DISPLAY_TIME_ZONE } from "@drivekhom/shared";

/** Towns the site knows how to ask the API about. A page exists only when that town has vehicles. */
export const TOWNS = [
  { slug: "guwahati", name: "Guwahati", locality: "Guwahati" },
] as const;

export type Town = (typeof TOWNS)[number];

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export type Photo = { url: string; thumbnails: { width: number; url: string }[] };

export type OpeningHour = {
  day: number;
  closed: boolean;
  opens: string | null;
  closes: string | null;
};

export type Listing = {
  id: string;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  /** Rent for 12 hours. */
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  photos: Photo[];
  rating: number | null;
  reviewCount: number;
  partner: { id: string; shopName: string };
  pickupPoint: {
    id: string;
    name: string;
    address: string;
    latitude?: number;
    longitude?: number;
    openingHours: OpeningHour[];
    rules: string[];
  };
  distanceKm?: number;
};

export type Shop = {
  id: string;
  shopName: string;
  rating: number | null;
  reviewCount: number;
  pickupPoints: Listing["pickupPoint"][];
  vehicles: Listing[];
};

export function townBySlug(slug: string): Town | null {
  return TOWNS.find((town) => town.slug === slug) ?? null;
}

export function townInAddress(address: string): Town | null {
  const hay = address.toLowerCase();
  return TOWNS.find((town) => hay.includes(town.name.toLowerCase())) ?? null;
}

export function rentalKind(type: string): "bike-rental" | "scooty-rental" | null {
  if (type === "bike") return "bike-rental";
  if (type === "scooter") return "scooty-rental";
  return null;
}

/** "bike, scooty and car", naming only the kinds in the list. */
export function kindsPhrase(vehicles: readonly { type: string }[]): string {
  const names = [
    { type: "bike", name: "bike" },
    { type: "scooter", name: "scooty" },
    { type: "car", name: "car" },
  ]
    .filter((kind) => vehicles.some((vehicle) => vehicle.type === kind.type))
    .map((kind) => kind.name);
  if (names.length < 2) return names[0] ?? "vehicle";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function lowestDayPaise(vehicles: readonly Listing[]): number | null {
  if (vehicles.length === 0) return null;
  return Math.min(...vehicles.map((vehicle) => vehicle.pricePerDayPaise));
}

/** Tomorrow 09:00 Asia/Kolkata, for one day. India has no daylight saving. */
/** Rent for a trip by whole and half days (12 hours), as the API's price.ts quotes it. */
export function rentPaise(
  rates: Pick<Listing, "pricePerDayPaise" | "pricePerHalfDayPaise">,
  pickupAt: string,
  returnAt: string,
): number | null {
  const hours = Math.ceil((Date.parse(returnAt) - Date.parse(pickupAt)) / 3_600_000);
  if (!(hours > 0)) return null;
  const halves = Math.ceil(hours / 12);
  const half =
    halves % 2 === 1 ? Math.min(rates.pricePerHalfDayPaise, rates.pricePerDayPaise) : 0;
  return Math.floor(halves / 2) * rates.pricePerDayPaise + half;
}

export function browseWindow(now = new Date()): { pickupAt: string; returnAt: string } {
  const wall = new Date(now.getTime() + IST_OFFSET_MS);
  const pickupUtc =
    Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + 1, 9, 0, 0) -
    IST_OFFSET_MS;
  return {
    pickupAt: new Date(pickupUtc).toISOString(),
    returnAt: new Date(pickupUtc + 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatPaise(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const frac = Math.abs(paise % 100);
  const grouped = new Intl.NumberFormat("en-IN").format(whole);
  if (frac === 0) return `₹${grouped}`;
  return `₹${grouped}.${String(frac).padStart(2, "0")}`;
}

/** No number until the API reports at least one review. */
export function reviewLabel(reviewCount: number, rating: number | null): string {
  if (reviewCount < 1 || rating == null) return "New";
  const noun = reviewCount === 1 ? "review" : "reviews";
  return `${rating} from ${reviewCount} ${noun}`;
}

/** Schema.org aggregate rating. Omitted unless real reviews exist. */
export function ratingNode(
  reviewCount: number,
  rating: number | null,
): { "@type": "AggregateRating"; ratingValue: number; reviewCount: number } | undefined {
  if (reviewCount < 1 || rating == null) return undefined;
  return { "@type": "AggregateRating", ratingValue: rating, reviewCount };
}

export function offerPrice(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const frac = Math.abs(paise % 100);
  return `${whole}.${String(frac).padStart(2, "0")}`;
}

export function fuelLabel(rule: string): string {
  if (rule === "full_to_full") return "Return it with a full tank.";
  if (rule === "same_level") return "Return it with the same fuel level.";
  return rule;
}

export function vehiclePath(vehicle: {
  brand: string;
  model: string;
  id: string;
}): string {
  return `/vehicles/${slugPart(vehicle.brand)}-${slugPart(vehicle.model)}-${vehicle.id}`;
}

export function partnerPath(partner: { shopName: string; id: string }): string {
  return `/partners/${slugPart(partner.shopName)}-${partner.id}`;
}

export function idFromSlug(slug: string): string | null {
  const match = /-([a-f0-9]{24})$/i.exec(slug);
  const id = match?.[1];
  return id ? id.toLowerCase() : null;
}

export function partnersOf(vehicles: readonly Listing[]): Listing["partner"][] {
  const seen = new Set<string>();
  const partners: Listing["partner"][] = [];
  for (const vehicle of vehicles) {
    if (seen.has(vehicle.partner.id)) continue;
    seen.add(vehicle.partner.id);
    partners.push(vehicle.partner);
  }
  return partners;
}

export function readListings(body: unknown): Listing[] | null {
  if (!isRecord(body) || !Array.isArray(body.vehicles)) return null;
  const vehicles: Listing[] = [];
  for (const row of body.vehicles) {
    const card = readListing(row);
    if (!card) return null;
    vehicles.push(card);
  }
  return vehicles;
}

export function readListing(value: unknown): Listing | null {
  if (!isRecord(value)) return null;
  const prices = [
    paise(value.pricePerHourPaise),
    paise(value.pricePerDayPaise),
    paise(value.pricePerWeekPaise),
    paise(value.depositPaise),
    paise(value.extraKmRatePaise),
    paise(value.lateFeePerHourPaise),
  ];
  if (prices.some((amount) => amount == null)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.type !== "string" ||
    typeof value.brand !== "string" ||
    typeof value.model !== "string" ||
    typeof value.registrationNumber !== "string" ||
    typeof value.fuelRule !== "string" ||
    typeof value.includedKmPerDay !== "number"
  ) {
    return null;
  }
  const partner = readPartner(value.partner);
  const pickupPoint = readPoint(value.pickupPoint);
  if (!partner || !pickupPoint) return null;
  const reviewCount = typeof value.reviewCount === "number" ? value.reviewCount : 0;
  const rating = typeof value.rating === "number" ? value.rating : null;
  const listing: Listing = {
    id: value.id,
    type: value.type,
    brand: value.brand,
    model: value.model,
    registrationNumber: value.registrationNumber,
    pricePerHourPaise: prices[0]!,
    pricePerDayPaise: prices[1]!,
    pricePerWeekPaise: prices[2]!,
    pricePerHalfDayPaise: paise(value.pricePerHalfDayPaise) ?? Math.round(prices[1]! / 2),
    depositPaise: prices[3]!,
    includedKmPerDay: value.includedKmPerDay,
    extraKmRatePaise: prices[4]!,
    lateFeePerHourPaise: prices[5]!,
    fuelRule: value.fuelRule,
    photos: Array.isArray(value.photos)
      ? value.photos.flatMap((photo) => {
          const parsed = readPhoto(photo);
          return parsed ? [parsed] : [];
        })
      : [],
    rating: reviewCount < 1 ? null : rating,
    reviewCount,
    partner,
    pickupPoint,
  };
  if (typeof value.distanceKm === "number") listing.distanceKm = value.distanceKm;
  return listing;
}

export function readShop(body: unknown): Shop | null {
  if (
    !isRecord(body) ||
    typeof body.id !== "string" ||
    typeof body.shopName !== "string"
  ) {
    return null;
  }
  const vehicles = Array.isArray(body.vehicles)
    ? body.vehicles.flatMap((row) => {
        const card = readListing(row);
        return card ? [card] : [];
      })
    : null;
  if (!vehicles) return null;
  const pickupPoints = Array.isArray(body.pickupPoints)
    ? body.pickupPoints.flatMap((row) => {
        const point = readPoint(row);
        return point ? [point] : [];
      })
    : [];
  const reviewCount = typeof body.reviewCount === "number" ? body.reviewCount : 0;
  return {
    id: body.id,
    shopName: body.shopName,
    rating: reviewCount < 1 || typeof body.rating !== "number" ? null : body.rating,
    reviewCount,
    pickupPoints,
    vehicles,
  };
}

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function hourLines(hours: readonly OpeningHour[]): string[] {
  return hours.flatMap((hour) => {
    const name = DAYS[hour.day];
    if (!name) return [];
    if (hour.closed) return [`${name}: closed`];
    if (!hour.opens || !hour.closes) return [];
    return [`${name}: ${hour.opens}–${hour.closes}`];
  });
}

function slugPart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function readPartner(value: unknown): Listing["partner"] | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.shopName !== "string"
  ) {
    return null;
  }
  return { id: value.id, shopName: value.shopName };
}

function readPoint(value: unknown): Listing["pickupPoint"] | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.address !== "string"
  ) {
    return null;
  }
  const openingHours = Array.isArray(value.openingHours)
    ? value.openingHours.flatMap((hour) => {
        if (
          !isRecord(hour) ||
          typeof hour.day !== "number" ||
          typeof hour.closed !== "boolean"
        ) {
          return [];
        }
        return [
          {
            day: hour.day,
            closed: hour.closed,
            opens: typeof hour.opens === "string" ? hour.opens : null,
            closes: typeof hour.closes === "string" ? hour.closes : null,
          },
        ];
      })
    : [];
  const latitude = typeof value.latitude === "number" ? value.latitude : undefined;
  const longitude = typeof value.longitude === "number" ? value.longitude : undefined;
  return {
    id: value.id,
    name: value.name,
    address: value.address,
    latitude,
    longitude,
    openingHours,
    rules: Array.isArray(value.rules)
      ? value.rules.filter((rule): rule is string => typeof rule === "string")
      : [],
  };
}

function readPhoto(value: unknown): Photo | null {
  if (!isRecord(value) || typeof value.url !== "string" || value.url.length === 0)
    return null;
  const thumbnails = Array.isArray(value.thumbnails)
    ? value.thumbnails.flatMap((thumb) => {
        if (
          !isRecord(thumb) ||
          typeof thumb.url !== "string" ||
          typeof thumb.width !== "number"
        ) {
          return [];
        }
        return [{ width: thumb.width, url: thumb.url }];
      })
    : [];
  return { url: value.url, thumbnails };
}

function paise(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function selfCheck(): Promise<void> {
  // An explicit type: TypeScript only lets assertion calls like assert.equal run on one.
  const assert: typeof import("node:assert/strict") = (await import("node:assert/strict"))
    .default;
  const window = browseWindow(new Date("2026-11-27T02:00:00.000Z"));
  assert.equal(window.pickupAt, "2026-11-28T03:30:00.000Z");
  assert.equal(window.returnAt, "2026-11-29T03:30:00.000Z");
  assert.equal(formatPaise(50000), "₹500");
  assert.equal(formatPaise(123456), "₹1,234.56");
  assert.equal(reviewLabel(0, 5), "New");
  assert.equal(reviewLabel(2, null), "New");
  assert.equal(reviewLabel(1, 4.5), "4.5 from 1 review");
  assert.equal(ratingNode(0, 5), undefined);
  assert.equal(ratingNode(3, null), undefined);
  assert.deepEqual(ratingNode(3, 4.5), {
    "@type": "AggregateRating",
    ratingValue: 4.5,
    reviewCount: 3,
  });
  assert.equal(kindsPhrase([]), "vehicle");
  assert.equal(kindsPhrase([{ type: "scooter" }]), "scooty");
  assert.equal(
    kindsPhrase([{ type: "car" }, { type: "bike" }, { type: "scooter" }]),
    "bike, scooty and car",
  );
  assert.equal(lowestDayPaise([]), null);
  assert.equal(offerPrice(50000), "500.00");
  assert.equal(offerPrice(123456), "1234.56");
  const id = "a".repeat(24);
  const path = vehiclePath({ brand: "Honda", model: "Pulsar 150", id });
  assert.equal(path, `/vehicles/honda-pulsar-150-${id}`);
  assert.equal(idFromSlug(path.slice("/vehicles/".length)), id);
  assert.equal(idFromSlug("honda-activa"), null);
  assert.equal(townBySlug("guwahati")?.locality, "Guwahati");
  assert.equal(townBySlug("shillong"), null);
  assert.equal(readListing({ id: "x", brand: "Honda" }), null);
}

if (process.argv[1]?.endsWith("listing.ts")) void selfCheck();

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "09:00" → "9 AM", "18:30" → "6:30 PM". */
export function clockLabel(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * Opening hours grouped into runs of days with the same times, Monday first:
 * "Every day · 9 AM – 6 PM", or "Mon–Sat · 9 AM – 6 PM" and "Sun · Closed".
 */
export function compactHours(hours: readonly OpeningHour[]): string[] {
  const text = (hour: OpeningHour | undefined) =>
    !hour || hour.closed || !hour.opens || !hour.closes
      ? "Closed"
      : `${clockLabel(hour.opens)} – ${clockLabel(hour.closes)}`;
  const week = [1, 2, 3, 4, 5, 6, 0].map((day) => ({
    day,
    text: text(hours.find((hour) => hour.day === day)),
  }));
  if (hours.length === 0) return [];
  if (week.every((row) => row.text === week[0]!.text))
    return [`Every day · ${week[0]!.text}`];
  const runs: { from: number; to: number; text: string }[] = [];
  for (const row of week) {
    const last = runs.at(-1);
    if (last && last.text === row.text) last.to = row.day;
    else runs.push({ from: row.day, to: row.day, text: row.text });
  }
  return runs.map((run) => {
    const days =
      run.from === run.to
        ? SHORT_DAYS[run.from]
        : `${SHORT_DAYS[run.from]}–${SHORT_DAYS[run.to]}`;
    return `${days} · ${run.text}`;
  });
}

/** A Google Maps directions link to a pickup point, by its pin when it has one. */
export function directionsUrl(point: Listing["pickupPoint"]): string {
  const destination =
    point.latitude != null && point.longitude != null
      ? `${point.latitude},${point.longitude}`
      : `${point.name}, ${point.address}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}
