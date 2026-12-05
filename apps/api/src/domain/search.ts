import { halfDayPrice } from "./price.js";
import { Types, type PipelineStage } from "mongoose";
import type { Env } from "../config/env.js";
import { HttpError } from "../http/errors.js";
import { Booking, SlotLock } from "../models/booking.js";
import { DocumentRecord, PickupPoint, Vehicle } from "../models/catalog.js";
import { Partner, User } from "../models/identity.js";
import { Review } from "../models/operations.js";
import { Settings, initialSettings } from "../models/system.js";
import { photoLinks } from "../storage/photos.js";
import {
  RELEASED_BOOKING_STATUSES,
  geoNearStage,
  passesSafety,
  selectAvailable,
  vehicleMatch,
  type HeldBooking,
  type HeldLock,
  type OwnedPaper,
  type RankedVehicle,
  type SafetyPaper,
  type SearchOrigin,
} from "./availability.js";

export type OpeningHourView = {
  day: number;
  closed: boolean;
  opens: string | null;
  closes: string | null;
};

export type PickupView = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  openingHours: OpeningHourView[];
  /** The shop's ride rules, written by the dealer. Empty when it wrote none. */
  rules: string[];
};

export type VehicleCard = {
  id: string;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  photos: ReturnType<typeof photoLinks>[];
  rating: number | null;
  reviewCount: number;
  partner: { id: string; shopName: string };
  pickupPoint: PickupView;
};

export type SearchHit = VehicleCard & { distanceKm: number };

type VehicleFields = {
  _id: unknown;
  partnerId: unknown;
  pickupPointId?: unknown;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  photos?: string[];
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise?: number | null;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  status: string;
  listed?: boolean;
};

type AggHit = {
  _id: unknown;
  partnerId: unknown;
  name: string;
  address: string;
  distanceKm: number;
  location?: { coordinates?: number[] };
  openingHours?: {
    day: number;
    closed: boolean;
    opens?: string | null;
    closes?: string | null;
  }[];
  rules?: unknown;
  vehicle: VehicleFields;
  partner: { _id: unknown; shopName: string; verificationStatus: string };
};

type Candidate = RankedVehicle & { card: VehicleCard };

export function buildSearchPipeline(input: {
  origin: { longitude: number; latitude: number };
  type?: string;
  carsEnabled: boolean;
  minPricePerDayPaise?: number;
  maxPricePerDayPaise?: number;
  partnerId?: string;
}): PipelineStage[] {
  const match = vehicleMatch(input);
  if (input.partnerId) match.partnerId = new Types.ObjectId(input.partnerId);
  return [
    geoNearStage(input.origin),
    {
      $lookup: {
        from: "vehicles",
        localField: "_id",
        foreignField: "pickupPointId",
        as: "vehicle",
      },
    },
    { $unwind: "$vehicle" },
    { $match: match },
    {
      $lookup: {
        from: "partners",
        localField: "partnerId",
        foreignField: "_id",
        as: "partner",
      },
    },
    { $unwind: "$partner" },
    { $match: { "partner.verificationStatus": "approved" } },
  ] as PipelineStage[];
}

export async function searchVehicles(
  env: Env,
  query: {
    pickupAt: Date;
    returnAt: Date;
    origin: SearchOrigin;
    type?: string;
    minPricePerDayPaise?: number;
    maxPricePerDayPaise?: number;
    partnerId?: string;
    sort: "nearest" | "price" | "rating";
    now?: Date;
  },
): Promise<{ origin: SearchOrigin; vehicles: SearchHit[] }> {
  const now = query.now ?? new Date();
  const rules = await readRules();
  if (query.type === "car" && !rules.carsEnabled) {
    return { origin: query.origin, vehicles: [] };
  }
  const rows = await PickupPoint.aggregate<AggHit>(
    buildSearchPipeline({
      origin: query.origin,
      type: query.type,
      carsEnabled: rules.carsEnabled,
      minPricePerDayPaise: query.minPricePerDayPaise,
      maxPricePerDayPaise: query.maxPricePerDayPaise,
      partnerId: query.partnerId,
    }),
  );
  const candidates: Candidate[] = [];
  for (const row of rows) {
    const point = pointFromAgg(row);
    if (!point) continue;
    const card = toCard(env, row.vehicle, row.partner, point, {
      rating: null,
      count: 0,
    });
    const candidate: Candidate = {
      vehicleId: card.id,
      partnerId: card.partner.id,
      listed: row.vehicle.listed === true,
      vehicleStatus: row.vehicle.status,
      partnerStatus: row.partner.verificationStatus,
      distanceKm: row.distanceKm,
      pricePerDayPaise: row.vehicle.pricePerDayPaise,
      rating: null,
      reviewCount: 0,
      card,
    };
    candidates.push(candidate);
  }
  if (candidates.length === 0) return { origin: query.origin, vehicles: [] };

  const vehicleIds = candidates.map((row) => row.vehicleId);
  const partnerIds = [...new Set(candidates.map((row) => row.partnerId))];
  const [papers, bookings, locks, ratings] = await Promise.all([
    loadPapers(vehicleIds, partnerIds),
    loadBookings(vehicleIds, query.pickupAt, query.returnAt, rules.gapMinutes),
    loadLocks(vehicleIds, query.pickupAt, query.returnAt, rules.gapMinutes),
    loadVehicleRatings(vehicleIds),
  ]);
  for (const candidate of candidates) {
    const rating = ratings.get(candidate.vehicleId);
    candidate.rating = rating?.rating ?? null;
    candidate.reviewCount = rating?.count ?? 0;
  }
  const kept = selectAvailable({
    candidates,
    papers,
    bookings,
    locks,
    pickupAt: query.pickupAt,
    returnAt: query.returnAt,
    gapMinutes: rules.gapMinutes,
    now,
    sort: query.sort,
  });
  return {
    origin: query.origin,
    vehicles: kept.map((row) => ({
      ...row.card,
      rating: row.rating,
      reviewCount: row.reviewCount,
      distanceKm: round2(row.distanceKm),
    })),
  };
}

export async function vehicleDetail(
  id: string,
  env: Env,
  now = new Date(),
): Promise<VehicleCard> {
  const vehicle = await loadVisibleVehicle(id);
  const partner = await Partner.findById(vehicle.partnerId).lean();
  const point = await PickupPoint.findById(vehicle.pickupPointId).lean();
  if (!partner || partner.verificationStatus !== "approved" || !point) {
    throw new HttpError(404, "Vehicle not found");
  }
  const papers = await loadPapers([String(vehicle._id)], [String(partner._id)]);
  if (
    !passesSafety({
      listed: vehicle.listed === true,
      vehicleStatus: vehicle.status,
      partnerStatus: partner.verificationStatus,
      returnAt: now,
      vehiclePapers: papersFor(papers, String(vehicle._id), "vehicle"),
      partnerPapers: papersFor(papers, String(partner._id), "partner"),
    })
  ) {
    throw new HttpError(404, "Vehicle not found");
  }
  const rating = await loadVehicleRatings([String(vehicle._id)]);
  const place = pointView(point);
  if (!place) throw new HttpError(404, "Vehicle not found");
  return toCard(
    env,
    vehicle,
    partner,
    place,
    rating.get(String(vehicle._id)) ?? { rating: null, count: 0 },
  );
}

export async function partnerDetail(id: string, env: Env, now = new Date()) {
  if (!Types.ObjectId.isValid(id)) throw new HttpError(400, "Invalid id");
  const rules = await readRules();
  const partner = await Partner.findById(id).lean();
  if (!partner || partner.verificationStatus !== "approved") {
    throw new HttpError(404, "Partner not found");
  }
  const [points, vehicles, rating, owner] = await Promise.all([
    PickupPoint.find({ partnerId: partner._id }).lean(),
    Vehicle.find({ partnerId: partner._id, status: "approved", listed: true }).lean(),
    loadPartnerRating(String(partner._id)),
    User.findById(partner.userId).select("phone").lean(),
  ]);
  const visible = vehicles.filter(
    (vehicle) => rules.carsEnabled || vehicle.type !== "car",
  );
  const papers = await loadPapers(
    visible.map((vehicle) => String(vehicle._id)),
    [String(partner._id)],
  );
  const ratings = await loadVehicleRatings(visible.map((vehicle) => String(vehicle._id)));
  const pointsById = new Map(points.map((point) => [String(point._id), point]));
  const cards: VehicleCard[] = [];
  for (const vehicle of visible) {
    if (
      !passesSafety({
        listed: vehicle.listed === true,
        vehicleStatus: vehicle.status,
        partnerStatus: partner.verificationStatus,
        returnAt: now,
        vehiclePapers: papersFor(papers, String(vehicle._id), "vehicle"),
        partnerPapers: papersFor(papers, String(partner._id), "partner"),
      })
    ) {
      continue;
    }
    const point = pointsById.get(String(vehicle.pickupPointId));
    if (!point) continue;
    const place = pointView(point);
    if (!place) continue;
    cards.push(
      toCard(
        env,
        vehicle,
        partner,
        place,
        ratings.get(String(vehicle._id)) ?? { rating: null, count: 0 },
      ),
    );
  }
  return {
    id: String(partner._id),
    shopName: partner.shopName,
    phone: owner?.phone ?? "",
    rating: rating.rating,
    reviewCount: rating.count,
    pickupPoints: points.flatMap((point) => {
      const place = pointView(point);
      return place ? [place] : [];
    }),
    vehicles: cards,
  };
}

async function loadVisibleVehicle(
  id: string,
): Promise<VehicleFields & { pickupPointId: unknown }> {
  if (!Types.ObjectId.isValid(id)) throw new HttpError(400, "Invalid id");
  const rules = await readRules();
  const vehicle = await Vehicle.findById(id).lean();
  if (!vehicle || vehicle.status !== "approved" || vehicle.listed !== true) {
    throw new HttpError(404, "Vehicle not found");
  }
  if (vehicle.type === "car" && !rules.carsEnabled)
    throw new HttpError(404, "Vehicle not found");
  return vehicle;
}

async function readRules(): Promise<{ gapMinutes: number; carsEnabled: boolean }> {
  const settings = await Settings.findOne({ key: "default" }).lean();
  return {
    gapMinutes: settings?.bookingGapMinutes ?? initialSettings.bookingGapMinutes,
    carsEnabled: settings?.carsEnabled ?? initialSettings.carsEnabled,
  };
}

async function loadPapers(
  vehicleIds: string[],
  partnerIds: string[],
): Promise<OwnedPaper[]> {
  if (vehicleIds.length === 0 && partnerIds.length === 0) return [];
  const docs = await DocumentRecord.find({
    $or: [
      { ownerType: "vehicle", ownerId: { $in: vehicleIds } },
      { ownerType: "partner", ownerId: { $in: partnerIds }, type: "rental_licence" },
    ],
  }).lean();
  return docs.map((doc) => ({
    ownerId: String(doc.ownerId),
    scope: doc.ownerType === "partner" ? "partner" : "vehicle",
    type: doc.type,
    reviewStatus: doc.reviewStatus,
    expiresAt: doc.expiresAt,
  }));
}

async function loadBookings(
  vehicleIds: string[],
  pickupAt: Date,
  returnAt: Date,
  gapMinutes: number,
): Promise<HeldBooking[]> {
  const gapMs = gapMinutes * 60_000;
  const rows = await Booking.find({
    vehicleId: { $in: vehicleIds },
    status: { $nin: [...RELEASED_BOOKING_STATUSES] },
    pickupAt: { $lt: new Date(returnAt.getTime() + gapMs) },
    returnAt: { $gt: new Date(pickupAt.getTime() - gapMs) },
  })
    .select("vehicleId status pickupAt returnAt")
    .lean();
  return rows.map((row) => ({
    vehicleId: String(row.vehicleId),
    status: row.status,
    pickupAt: row.pickupAt,
    returnAt: row.returnAt,
  }));
}

async function loadLocks(
  vehicleIds: string[],
  pickupAt: Date,
  returnAt: Date,
  gapMinutes: number,
): Promise<HeldLock[]> {
  const gapMs = gapMinutes * 60_000;
  const rows = await SlotLock.find({
    vehicleId: { $in: vehicleIds },
    from: { $lt: new Date(returnAt.getTime() + gapMs) },
    to: { $gt: new Date(pickupAt.getTime() - gapMs) },
  })
    .select("vehicleId purpose from to expiresAt")
    .lean();
  return rows.map((row) => ({
    vehicleId: String(row.vehicleId),
    purpose: row.purpose,
    from: row.from,
    to: row.to,
    expiresAt: row.expiresAt,
  }));
}

async function loadVehicleRatings(
  vehicleIds: string[],
): Promise<Map<string, { rating: number | null; count: number }>> {
  const rows = await Review.aggregate<{ _id: unknown; rating: number; count: number }>([
    { $match: { vehicleId: { $in: vehicleIds.map((id) => new Types.ObjectId(id)) } } },
    { $group: { _id: "$vehicleId", rating: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  return new Map(
    rows.map((row) => [
      String(row._id),
      { rating: round2(row.rating), count: row.count },
    ]),
  );
}

async function loadPartnerRating(
  partnerId: string,
): Promise<{ rating: number | null; count: number }> {
  const rows = await Review.aggregate<{ rating: number; count: number }>([
    { $match: { partnerId: new Types.ObjectId(partnerId) } },
    { $group: { _id: null, rating: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  const row = rows[0];
  if (!row || row.count === 0) return { rating: null, count: 0 };
  return { rating: round2(row.rating), count: row.count };
}

function papersFor(
  papers: readonly OwnedPaper[],
  ownerId: string,
  scope: OwnedPaper["scope"],
): SafetyPaper[] {
  return papers.filter((paper) => paper.ownerId === ownerId && paper.scope === scope);
}

function pointFromAgg(row: AggHit): PickupView | null {
  const place = coordinatesOf(row.location);
  if (!place) return null;
  return {
    id: String(row._id),
    name: row.name,
    address: row.address,
    latitude: place.latitude,
    longitude: place.longitude,
    openingHours: hoursOf(row.openingHours),
    rules: rulesOf(row.rules),
  };
}

function pointView(point: {
  _id: unknown;
  name: string;
  address: string;
  location?: unknown;
  openingHours?: unknown;
  rules?: unknown;
}): PickupView | null {
  const place = coordinatesOf(point.location);
  if (!place) return null;
  return {
    id: String(point._id),
    name: point.name,
    address: point.address,
    latitude: place.latitude,
    longitude: place.longitude,
    openingHours: hoursOf(point.openingHours),
    rules: rulesOf(point.rules),
  };
}

function rulesOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((rule): rule is string => typeof rule === "string" && rule.trim() !== "")
    : [];
}

function toCard(
  env: Env,
  vehicle: VehicleFields,
  partner: { _id: unknown; shopName: string },
  point: PickupView,
  rating: { rating: number | null; count: number },
): VehicleCard {
  return {
    id: String(vehicle._id),
    type: vehicle.type,
    brand: vehicle.brand,
    model: vehicle.model,
    registrationNumber: vehicle.registrationNumber,
    pricePerHourPaise: vehicle.pricePerHourPaise,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    pricePerWeekPaise: vehicle.pricePerWeekPaise,
    pricePerHalfDayPaise: halfDayPrice({
      pricePerDayPaise: vehicle.pricePerDayPaise,
      pricePerHalfDayPaise: vehicle.pricePerHalfDayPaise ?? undefined,
    }),
    depositPaise: vehicle.depositPaise,
    includedKmPerDay: vehicle.includedKmPerDay,
    extraKmRatePaise: vehicle.extraKmRatePaise,
    lateFeePerHourPaise: vehicle.lateFeePerHourPaise,
    fuelRule: vehicle.fuelRule,
    photos: (vehicle.photos ?? []).map((key) =>
      photoLinks(env.PUBLIC_PHOTO_BASE_URL, key),
    ),
    rating: rating.rating,
    reviewCount: rating.count,
    partner: { id: String(partner._id), shopName: partner.shopName },
    pickupPoint: point,
  };
}

function coordinatesOf(
  location: unknown,
): { longitude: number; latitude: number } | null {
  if (typeof location !== "object" || location == null) return null;
  const coordinates = (location as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = coordinates[0];
  const latitude = coordinates[1];
  if (typeof longitude !== "number" || typeof latitude !== "number") return null;
  return { longitude, latitude };
}

function hoursOf(value: unknown): OpeningHourView[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((hour) => {
    if (typeof hour !== "object" || hour == null) return [];
    const row = hour as {
      day?: unknown;
      closed?: unknown;
      opens?: unknown;
      closes?: unknown;
    };
    if (typeof row.day !== "number" || typeof row.closed !== "boolean") return [];
    return [
      {
        day: row.day,
        closed: row.closed,
        opens: typeof row.opens === "string" ? row.opens : null,
        closes: typeof row.closes === "string" ? row.closes : null,
      },
    ];
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
