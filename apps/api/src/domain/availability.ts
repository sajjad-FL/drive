import { LAUNCH_VEHICLE_TYPES, LOCALITIES } from "@drivekhom/shared";
import { HttpError } from "../http/errors.js";
import { VEHICLE_PAPERS } from "./expiry.js";

export { LOCALITIES };

/** Bookings in these statuses no longer occupy the vehicle. */
export const RELEASED_BOOKING_STATUSES = [
  "EXPIRED",
  "REJECTED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export type SafetyPaper = {
  type: string;
  reviewStatus: string;
  expiresAt: Date;
};

export type OwnedPaper = SafetyPaper & {
  ownerId: string;
  scope: "vehicle" | "partner";
};

export type HeldBooking = {
  vehicleId: string;
  status: string;
  pickupAt: Date;
  returnAt: Date;
};

export type HeldLock = {
  vehicleId: string;
  purpose: string;
  from: Date;
  to: Date;
  expiresAt: Date;
};

export type RankedVehicle = {
  vehicleId: string;
  partnerId: string;
  listed: boolean;
  vehicleStatus: string;
  partnerStatus: string;
  distanceKm: number;
  pricePerDayPaise: number;
  rating: number | null;
  reviewCount: number;
};

export type SearchOrigin = {
  latitude: number;
  longitude: number;
  locality: string | null;
};

export function resolveOrigin(input: {
  latitude?: number;
  longitude?: number;
  locality?: string;
}): SearchOrigin {
  const hasLat = input.latitude != null;
  const hasLng = input.longitude != null;
  if (hasLat !== hasLng) {
    throw new HttpError(400, "Latitude and longitude are both required");
  }
  if (hasLat && hasLng && input.latitude != null && input.longitude != null) {
    return {
      latitude: input.latitude,
      longitude: input.longitude,
      locality: input.locality ?? null,
    };
  }
  const name = input.locality?.trim();
  if (!name) throw new HttpError(400, "Choose a location or a known locality");
  const place = LOCALITIES.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!place) throw new HttpError(400, "Unknown locality");
  return { latitude: place.latitude, longitude: place.longitude, locality: place.name };
}

/**
 * GeoJSON `$geoNear` distances are metres. `distanceMultiplier` turns them into
 * kilometres. `near` is a GeoJSON Point, so this is not the radians form.
 * `$geoNear` must stay the first stage.
 */
export function geoNearStage(origin: { longitude: number; latitude: number }) {
  return {
    $geoNear: {
      near: { type: "Point" as const, coordinates: [origin.longitude, origin.latitude] },
      key: "location",
      distanceField: "distanceKm",
      distanceMultiplier: 0.001,
      spherical: true,
    },
  };
}

export function vehicleMatch(input: {
  type?: string;
  carsEnabled: boolean;
  minPricePerDayPaise?: number;
  maxPricePerDayPaise?: number;
  partnerId?: string;
}): Record<string, unknown> {
  const match: Record<string, unknown> = {
    "vehicle.status": "approved",
    "vehicle.listed": true,
  };
  if (input.type) {
    match["vehicle.type"] = input.type;
  } else if (!input.carsEnabled) {
    match["vehicle.type"] = { $in: [...LAUNCH_VEHICLE_TYPES] };
  }
  const price: Record<string, number> = {};
  if (input.minPricePerDayPaise != null) price.$gte = input.minPricePerDayPaise;
  if (input.maxPricePerDayPaise != null) price.$lte = input.maxPricePerDayPaise;
  if (Object.keys(price).length > 0) match["vehicle.pricePerDayPaise"] = price;
  if (input.partnerId) match.partnerId = input.partnerId;
  return match;
}

export function passesSafety(input: {
  listed: boolean;
  vehicleStatus: string;
  partnerStatus: string;
  returnAt: Date;
  vehiclePapers: readonly SafetyPaper[];
  partnerPapers: readonly SafetyPaper[];
}): boolean {
  if (!input.listed || input.vehicleStatus !== "approved") return false;
  if (input.partnerStatus !== "approved") return false;
  const valid = (papers: readonly SafetyPaper[], type: string) =>
    papers.some(
      (paper) =>
        paper.type === type &&
        paper.reviewStatus === "approved" &&
        paper.expiresAt > input.returnAt,
    );
  if (!valid(input.partnerPapers, "rental_licence")) return false;
  return VEHICLE_PAPERS.every((type) => valid(input.vehiclePapers, type));
}

export function bookingOccupies(status: string): boolean {
  return !(RELEASED_BOOKING_STATUSES as readonly string[]).includes(status);
}

export function lockOccupies(
  lock: { purpose: string; expiresAt: Date },
  now: Date,
): boolean {
  if (lock.purpose === "blocked") return true;
  if (lock.purpose === "payment_hold" || lock.purpose === "reserved") {
    return lock.expiresAt.getTime() > now.getTime();
  }
  return false;
}

/** True when the trip meets an occupied window, including the gap on both sides. */
export function overlapsBookingWindow(
  pickupAt: Date,
  returnAt: Date,
  window: { from: Date; to: Date },
  gapMinutes: number,
): boolean {
  const gapMs = gapMinutes * 60_000;
  const from = window.from.getTime() - gapMs;
  const to = window.to.getTime() + gapMs;
  return pickupAt.getTime() < to && from < returnAt.getTime();
}

export function isAvailable(input: {
  pickupAt: Date;
  returnAt: Date;
  gapMinutes: number;
  now: Date;
  bookings: readonly { status: string; pickupAt: Date; returnAt: Date }[];
  locks: readonly { purpose: string; from: Date; to: Date; expiresAt: Date }[];
}): boolean {
  for (const booking of input.bookings) {
    if (!bookingOccupies(booking.status)) continue;
    if (
      overlapsBookingWindow(
        input.pickupAt,
        input.returnAt,
        { from: booking.pickupAt, to: booking.returnAt },
        input.gapMinutes,
      )
    ) {
      return false;
    }
  }
  for (const lock of input.locks) {
    if (!lockOccupies(lock, input.now)) continue;
    if (
      overlapsBookingWindow(
        input.pickupAt,
        input.returnAt,
        { from: lock.from, to: lock.to },
        input.gapMinutes,
      )
    ) {
      return false;
    }
  }
  return true;
}

export function sortResults<T extends RankedVehicle>(
  rows: readonly T[],
  sort: "nearest" | "price" | "rating",
): T[] {
  const copy = [...rows];
  copy.sort((left, right) => {
    if (sort === "price") {
      return (
        left.pricePerDayPaise - right.pricePerDayPaise ||
        left.distanceKm - right.distanceKm
      );
    }
    if (sort === "rating") {
      if (left.reviewCount === 0 && right.reviewCount !== 0) return 1;
      if (right.reviewCount === 0 && left.reviewCount !== 0) return -1;
      return (
        (right.rating ?? 0) - (left.rating ?? 0) || left.distanceKm - right.distanceKm
      );
    }
    return left.distanceKm - right.distanceKm;
  });
  return copy;
}

export function selectAvailable<T extends RankedVehicle>(input: {
  candidates: readonly T[];
  papers: readonly OwnedPaper[];
  bookings: readonly HeldBooking[];
  locks: readonly HeldLock[];
  pickupAt: Date;
  returnAt: Date;
  gapMinutes: number;
  now: Date;
  sort: "nearest" | "price" | "rating";
}): T[] {
  const kept = input.candidates.filter((candidate) => {
    const vehiclePapers = input.papers.filter(
      (paper) => paper.scope === "vehicle" && paper.ownerId === candidate.vehicleId,
    );
    const partnerPapers = input.papers.filter(
      (paper) => paper.scope === "partner" && paper.ownerId === candidate.partnerId,
    );
    if (
      !passesSafety({
        listed: candidate.listed,
        vehicleStatus: candidate.vehicleStatus,
        partnerStatus: candidate.partnerStatus,
        returnAt: input.returnAt,
        vehiclePapers,
        partnerPapers,
      })
    ) {
      return false;
    }
    return isAvailable({
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      gapMinutes: input.gapMinutes,
      now: input.now,
      bookings: input.bookings.filter(
        (booking) => booking.vehicleId === candidate.vehicleId,
      ),
      locks: input.locks.filter((lock) => lock.vehicleId === candidate.vehicleId),
    });
  });
  return sortResults(kept, input.sort);
}
