import request from "supertest";
import { describe, expect, it } from "vitest";
import { LAUNCH_VEHICLE_TYPES } from "@drivekhom/shared";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import {
  LOCALITIES,
  geoNearStage,
  isAvailable,
  passesSafety,
  resolveOrigin,
  selectAvailable,
  vehicleMatch,
  type OwnedPaper,
  type RankedVehicle,
} from "../src/domain/availability.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { buildSearchPipeline } from "../src/domain/search.js";
import { HttpError } from "../src/http/errors.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const stack = testCatalog(env);
const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

describe("search rules", () => {
  it("keeps the gap stored on the settings document", () => {
    const stored = new Settings(initialSettings);
    const noGap = new Settings(initialSettings);
    noGap.bookingGapMinutes = 0;
    const tripEnd = new Date("2026-12-01T10:00:00.000Z");
    const previous = {
      status: "COMPLETED",
      pickupAt: new Date(tripEnd.getTime() - 60 * 60_000),
      returnAt: tripEnd,
    };
    const afterGap = new Date(tripEnd.getTime() + stored.bookingGapMinutes * 60_000);
    const insideGap = new Date(afterGap.getTime() - 60_000);
    const later = new Date(afterGap.getTime() + 60 * 60_000);

    expect(
      isAvailable({
        pickupAt: afterGap,
        returnAt: later,
        gapMinutes: stored.bookingGapMinutes,
        now: tripEnd,
        bookings: [previous],
        locks: [],
      }),
    ).toBe(true);
    expect(
      isAvailable({
        pickupAt: insideGap,
        returnAt: later,
        gapMinutes: stored.bookingGapMinutes,
        now: tripEnd,
        bookings: [previous],
        locks: [],
      }),
    ).toBe(false);
    expect(
      isAvailable({
        pickupAt: insideGap,
        returnAt: later,
        gapMinutes: noGap.bookingGapMinutes,
        now: tripEnd,
        bookings: [previous],
        locks: [],
      }),
    ).toBe(true);
  });

  it("ignores a released booking and an expired hold, and keeps a calendar block", () => {
    const now = new Date("2026-12-01T08:00:00.000Z");
    const pickupAt = new Date("2026-12-01T10:00:00.000Z");
    const returnAt = new Date("2026-12-01T16:00:00.000Z");
    const window = { from: pickupAt, to: returnAt, pickupAt, returnAt };

    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [{ status: "CANCELLED", pickupAt, returnAt }],
        locks: [],
      }),
    ).toBe(true);
    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [],
        locks: [
          {
            purpose: "payment_hold",
            from: window.from,
            to: window.to,
            expiresAt: new Date(now.getTime() - 1_000),
          },
        ],
      }),
    ).toBe(true);
    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [],
        locks: [
          {
            purpose: "payment_hold",
            from: window.from,
            to: window.to,
            expiresAt: new Date(now.getTime() + 60_000),
          },
        ],
      }),
    ).toBe(false);
    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [],
        locks: [
          {
            purpose: "blocked",
            from: window.from,
            to: window.to,
            expiresAt: new Date(now.getTime() - 1_000),
          },
        ],
      }),
    ).toBe(false);
  });

  it("frees expired, rejected, and no-show trips, and keeps a live reservation", () => {
    const now = new Date("2026-12-01T08:00:00.000Z");
    const pickupAt = new Date("2026-12-01T10:00:00.000Z");
    const returnAt = new Date("2026-12-01T16:00:00.000Z");
    for (const status of ["EXPIRED", "REJECTED", "NO_SHOW"]) {
      expect(
        isAvailable({
          pickupAt,
          returnAt,
          gapMinutes: 0,
          now,
          bookings: [{ status, pickupAt, returnAt }],
          locks: [],
        }),
      ).toBe(true);
    }
    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [],
        locks: [
          {
            purpose: "reserved",
            from: pickupAt,
            to: returnAt,
            expiresAt: new Date(now.getTime() + 60_000),
          },
        ],
      }),
    ).toBe(false);
    expect(
      isAvailable({
        pickupAt,
        returnAt,
        gapMinutes: 0,
        now,
        bookings: [],
        locks: [
          {
            purpose: "reserved",
            from: pickupAt,
            to: returnAt,
            expiresAt: new Date(now.getTime() - 1_000),
          },
        ],
      }),
    ).toBe(true);
  });

  it("applies the stored gap on the early side of an existing trip", () => {
    const stored = new Settings(initialSettings);
    const occupiedFrom = new Date("2026-12-02T10:00:00.000Z");
    const occupiedTo = new Date("2026-12-02T12:00:00.000Z");
    const gap = stored.bookingGapMinutes * 60_000;
    const earlier = new Date(occupiedFrom.getTime() - gap);
    expect(
      isAvailable({
        pickupAt: new Date(earlier.getTime() - 60 * 60_000),
        returnAt: earlier,
        gapMinutes: stored.bookingGapMinutes,
        now: occupiedFrom,
        bookings: [{ status: "CONFIRMED", pickupAt: occupiedFrom, returnAt: occupiedTo }],
        locks: [],
      }),
    ).toBe(true);
    expect(
      isAvailable({
        pickupAt: new Date(earlier.getTime() - 60 * 60_000),
        returnAt: new Date(earlier.getTime() + 60_000),
        gapMinutes: stored.bookingGapMinutes,
        now: occupiedFrom,
        bookings: [{ status: "CONFIRMED", pickupAt: occupiedFrom, returnAt: occupiedTo }],
        locks: [],
      }),
    ).toBe(false);
  });

  it("requires approved papers that outlast the return", () => {
    const returnAt = new Date("2026-12-02T10:00:00.000Z");
    const papers = readyPapers(returnAt);
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "approved",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: papers.vehicle,
        partnerPapers: papers.partner,
      }),
    ).toBe(true);

    const expiring = readyPapers(returnAt);
    const puc = expiring.vehicle.find((paper) => paper.type === "puc");
    if (!puc) throw new Error("missing puc");
    puc.expiresAt = returnAt;
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "approved",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: expiring.vehicle,
        partnerPapers: expiring.partner,
      }),
    ).toBe(false);

    const pending = readyPapers(returnAt);
    const insurance = pending.vehicle.find((paper) => paper.type === "insurance");
    if (!insurance) throw new Error("missing insurance");
    insurance.reviewStatus = "pending";
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "approved",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: pending.vehicle,
        partnerPapers: pending.partner,
      }),
    ).toBe(false);
    expect(
      passesSafety({
        listed: false,
        vehicleStatus: "approved",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: papers.vehicle,
        partnerPapers: papers.partner,
      }),
    ).toBe(false);
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "approved",
        partnerStatus: "rejected",
        returnAt,
        vehiclePapers: papers.vehicle,
        partnerPapers: papers.partner,
      }),
    ).toBe(false);
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "pending_review",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: papers.vehicle,
        partnerPapers: papers.partner,
      }),
    ).toBe(false);
    expect(
      passesSafety({
        listed: true,
        vehicleStatus: "approved",
        partnerStatus: "approved",
        returnAt,
        vehiclePapers: papers.vehicle,
        partnerPapers: [],
      }),
    ).toBe(false);
  });

  it("drops an unsafe or overlapping vehicle and sorts the rest by price", () => {
    const stored = new Settings(initialSettings);
    const pickupAt = new Date("2026-12-03T04:00:00.000Z");
    const returnAt = new Date("2026-12-03T12:00:00.000Z");
    const near = candidate("near", "shop", { distanceKm: 0.4, pricePerDayPaise: 80_000 });
    const cheap = candidate("cheap", "shop", { distanceKm: 2, pricePerDayPaise: 40_000 });
    const taken = candidate("taken", "shop", {
      distanceKm: 0.2,
      pricePerDayPaise: 10_000,
    });
    const papers = [
      ...owned("near", "shop", returnAt),
      ...owned("cheap", "shop", returnAt),
      ...owned("taken", "shop", returnAt),
    ];
    const puc = papers.find((paper) => paper.ownerId === "near" && paper.type === "puc");
    if (!puc) throw new Error("missing puc");
    puc.expiresAt = pickupAt;

    const kept = selectAvailable({
      candidates: [near, cheap, taken],
      papers,
      bookings: [
        {
          vehicleId: "taken",
          status: "CONFIRMED",
          pickupAt: new Date(
            returnAt.getTime() + stored.bookingGapMinutes * 60_000 - 60_000,
          ),
          returnAt: new Date(returnAt.getTime() + 2 * 60 * 60_000),
        },
      ],
      locks: [],
      pickupAt,
      returnAt,
      gapMinutes: stored.bookingGapMinutes,
      now: pickupAt,
      sort: "price",
    });

    expect(kept.map((row) => row.vehicleId)).toEqual(["cheap"]);
  });

  it("sorts unrated vehicles after rated ones", () => {
    const rows = [
      candidate("far", "shop", { distanceKm: 5, rating: 5, reviewCount: 1 }),
      candidate("new", "shop", { distanceKm: 0.1, rating: null, reviewCount: 0 }),
      candidate("mid", "shop", { distanceKm: 1, rating: 4, reviewCount: 2 }),
    ];
    expect(selectAvailable(open(rows, "rating")).map((row) => row.vehicleId)).toEqual([
      "far",
      "mid",
      "new",
    ]);
    expect(selectAvailable(open(rows, "nearest")).map((row) => row.vehicleId)).toEqual([
      "new",
      "mid",
      "far",
    ]);
  });

  it("reads the cars flag from settings and puts $geoNear first, in kilometres", () => {
    const settings = new Settings(initialSettings);
    expect(settings.carsEnabled).toBe(true);
    expect(
      Object.keys(vehicleMatch({ carsEnabled: settings.carsEnabled })),
    ).not.toContain("vehicle.type");
    const noCars = new Settings(initialSettings);
    noCars.carsEnabled = false;
    expect(vehicleMatch({ carsEnabled: noCars.carsEnabled })).toMatchObject({
      "vehicle.status": "approved",
      "vehicle.listed": true,
      "vehicle.type": { $in: [...LAUNCH_VEHICLE_TYPES] },
    });
    const openCars = new Settings(initialSettings);
    expect(
      vehicleMatch({ carsEnabled: openCars.carsEnabled, type: "car" })["vehicle.type"],
    ).toBe("car");

    const origin = { longitude: 90.27, latitude: 26.4 };
    const pipeline = buildSearchPipeline({ origin, carsEnabled: settings.carsEnabled });
    expect(pipeline[0]).toEqual(geoNearStage(origin));
    expect(pipeline[0]).toEqual({
      $geoNear: {
        near: { type: "Point", coordinates: [origin.longitude, origin.latitude] },
        key: "location",
        distanceField: "distanceKm",
        distanceMultiplier: 0.001,
        spherical: true,
      },
    });
  });

  it("resolves a locality when the request has no coordinates", () => {
    const place = LOCALITIES.find((item) => item.name === "Station Road");
    if (!place) throw new Error("missing locality");
    expect(resolveOrigin({ locality: "station road" })).toEqual({
      latitude: place.latitude,
      longitude: place.longitude,
      locality: place.name,
    });
    expect(resolveOrigin({ latitude: 26.4, longitude: 90.27 })).toEqual({
      latitude: 26.4,
      longitude: 90.27,
      locality: null,
    });
    expect(() => resolveOrigin({ latitude: 26.4 })).toThrow(HttpError);
    expect(() => resolveOrigin({ locality: "Guwahati" })).toThrow(HttpError);
  });
});

describe("search HTTP", () => {
  it("rejects a search with no place and a bad detail id", async () => {
    const missing = await request(app).get("/search");
    expect(missing.status).toBe(400);

    const vehicle = await request(app).get("/vehicles/nope");
    expect(vehicle.status).toBe(400);
    expect(vehicle.body.error).toBe("Invalid id");

    const partner = await request(app).get("/partners/nope");
    expect(partner.status).toBe(400);
    expect(partner.body.error).toBe("Invalid id");
  });
});

function readyPapers(returnAt: Date) {
  const expiresAt = new Date(returnAt.getTime() + 60_000);
  return {
    vehicle: VEHICLE_PAPERS.map((type) => ({
      type,
      reviewStatus: "approved",
      expiresAt,
    })),
    partner: [{ type: "rental_licence", reviewStatus: "approved", expiresAt }],
  };
}

function owned(vehicleId: string, partnerId: string, returnAt: Date): OwnedPaper[] {
  const papers = readyPapers(returnAt);
  return [
    ...papers.vehicle.map((paper) => ({
      ...paper,
      ownerId: vehicleId,
      scope: "vehicle" as const,
    })),
    ...papers.partner.map((paper) => ({
      ...paper,
      ownerId: partnerId,
      scope: "partner" as const,
    })),
  ];
}

function candidate(
  vehicleId: string,
  partnerId: string,
  extra: Partial<RankedVehicle>,
): RankedVehicle {
  return {
    vehicleId,
    partnerId,
    listed: true,
    vehicleStatus: "approved",
    partnerStatus: "approved",
    distanceKm: 1,
    pricePerDayPaise: 50_000,
    rating: null,
    reviewCount: 0,
    ...extra,
  };
}

function open(candidates: RankedVehicle[], sort: "nearest" | "price" | "rating") {
  const returnAt = new Date("2026-12-03T12:00:00.000Z");
  return {
    candidates,
    papers: candidates.flatMap((row) => owned(row.vehicleId, row.partnerId, returnAt)),
    bookings: [],
    locks: [],
    pickupAt: new Date("2026-12-03T04:00:00.000Z"),
    returnAt,
    gapMinutes: 0,
    now: new Date("2026-12-03T04:00:00.000Z"),
    sort,
  };
}
