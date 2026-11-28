import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { HttpError } from "../src/http/errors.js";
import {
  assertBookingStatusWrite,
  startBooking,
  transitionBooking,
  type BookingState,
} from "../src/domain/booking-status.js";
import { bookingFeePaise, paymentHoldExpiresAt } from "../src/domain/money.js";
import { SlotLock } from "../src/models/booking.js";
import {
  DocumentRecord,
  PickupPoint,
  Vehicle,
  pickupPointSchema,
} from "../src/models/catalog.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { buildSeedPlan } from "../src/seed/kokrajhar.js";

const actor = new Types.ObjectId().toHexString();

function blankBooking(): BookingState {
  return { status: "PAYMENT_PENDING", statusHistory: [], $locals: {} };
}

describe("booking status", () => {
  it("records who, when, and why on each change", () => {
    const booking = blankBooking();
    const at = new Date("2026-11-27T03:00:00.000Z");
    startBooking(booking, {
      actorId: actor,
      role: "customer",
      reason: "Customer started payment",
      at,
    });
    transitionBooking(booking, {
      to: "REQUESTED",
      actorId: actor,
      role: "system",
      reason: "Booking fee captured",
      at,
    });

    expect(booking.status).toBe("REQUESTED");
    expect(booking.statusHistory).toEqual([
      {
        from: null,
        to: "PAYMENT_PENDING",
        actorId: actor,
        at,
        reason: "Customer started payment",
      },
      {
        from: "PAYMENT_PENDING",
        to: "REQUESTED",
        actorId: actor,
        at,
        reason: "Booking fee captured",
      },
    ]);
  });

  it("rejects a jump that skips the path", () => {
    const booking = blankBooking();
    startBooking(booking, { actorId: actor, role: "customer", reason: "Opened" });
    expect(() =>
      transitionBooking(booking, {
        to: "ON_TRIP",
        actorId: actor,
        role: "customer",
        reason: "Skip",
      }),
    ).toThrow(/PAYMENT_PENDING/);
    expect(booking.status).toBe("PAYMENT_PENDING");
  });

  it("blocks a direct status write on a saved booking", () => {
    expect(() =>
      assertBookingStatusWrite({
        isNew: false,
        status: "CONFIRMED",
        statusHistory: [{ to: "CONFIRMED" }],
        isModified: (path) => path === "status",
      }),
    ).toThrow(/transitionBooking/);
  });

  it("allows the write after the transition function flags it", () => {
    const booking = blankBooking();
    startBooking(booking, { actorId: actor, role: "customer", reason: "Opened" });
    transitionBooking(booking, {
      to: "REQUESTED",
      actorId: actor,
      role: "system",
      reason: "Paid",
    });
    expect(() =>
      assertBookingStatusWrite({
        isNew: false,
        status: booking.status,
        statusHistory: booking.statusHistory,
        $locals: booking.$locals,
        isModified: () => true,
      }),
    ).not.toThrow();
  });

  it("walks the trip and refuses roles that do not own the move", () => {
    const booking = blankBooking();
    const at = new Date("2026-11-27T03:00:00.000Z");
    startBooking(booking, { actorId: actor, role: "customer", reason: "Opened", at });
    const step = (
      to: BookingState["status"],
      role: "customer" | "partner" | "admin" | "system",
      reason: string,
    ) => {
      transitionBooking(booking, { to, actorId: actor, role, reason, at });
    };
    step("REQUESTED", "system", "Booking fee captured");
    expect(() => step("CONFIRMED", "admin", "Admin accepted")).toThrow(/admin cannot/);
    step("CONFIRMED", "partner", "Partner accepted");
    expect(() => step("NO_SHOW", "admin", "Admin no-show")).toThrow(/admin cannot/);
    expect(() => step("NO_SHOW", "partner", "Partner no-show")).toThrow(/partner cannot/);
    step("NO_SHOW", "system", "No handover");
    expect(booking.status).toBe("NO_SHOW");
    expect(() => step("CANCELLED", "admin", "Too late")).toThrow(/Cannot move/);

    const riding = blankBooking();
    startBooking(riding, { actorId: actor, role: "customer", reason: "Opened", at });
    transitionBooking(riding, {
      to: "REQUESTED",
      actorId: actor,
      role: "system",
      reason: "Booking fee captured",
      at,
    });
    transitionBooking(riding, {
      to: "CONFIRMED",
      actorId: actor,
      role: "partner",
      reason: "Partner accepted",
      at,
    });
    transitionBooking(riding, {
      to: "ON_TRIP",
      actorId: actor,
      role: "partner",
      reason: "Handover recorded",
      at,
    });
    expect(() =>
      transitionBooking(riding, {
        to: "INCIDENT",
        actorId: actor,
        role: "admin",
        reason: "Admin incident",
        at,
      }),
    ).toThrow(/admin cannot/);
    transitionBooking(riding, {
      to: "INCIDENT",
      actorId: actor,
      role: "customer",
      reason: "SOS",
      at,
    });
    transitionBooking(riding, {
      to: "ON_TRIP",
      actorId: actor,
      role: "partner",
      reason: "Fixed",
      at,
    });
    transitionBooking(riding, {
      to: "RETURNED",
      actorId: actor,
      role: "partner",
      reason: "Return recorded",
      at,
    });
    expect(() =>
      transitionBooking(riding, {
        to: "COMPLETED",
        actorId: actor,
        role: "admin",
        reason: "Admin closed it",
        at,
      }),
    ).toThrow(/admin cannot/);
    transitionBooking(riding, {
      to: "COMPLETED",
      actorId: actor,
      role: "customer",
      reason: "Customer accepted the bill",
      at,
    });
    transitionBooking(riding, {
      to: "DISPUTED",
      actorId: actor,
      role: "customer",
      reason: "Damage charge",
      at,
    });
    expect(() =>
      transitionBooking(riding, {
        to: "COMPLETED",
        actorId: actor,
        role: "partner",
        reason: "Partner closed it",
        at,
      }),
    ).toThrow(/partner cannot/);
    transitionBooking(riding, {
      to: "COMPLETED",
      actorId: actor,
      role: "admin",
      reason: "Resolved",
      at,
    });
    expect(riding.statusHistory.at(-1)).toMatchObject({
      from: "DISPUTED",
      to: "COMPLETED",
      actorId: actor,
      reason: "Resolved",
    });
  });

  it("requires a customer, an actor, and a reason to start or move", () => {
    const booking = blankBooking();
    expect(() =>
      startBooking(booking, { actorId: actor, role: "partner", reason: "Opened" }),
    ).toThrow(HttpError);
    expect(() =>
      startBooking(booking, { actorId: actor, role: "admin", reason: "Opened" }),
    ).toThrow(/customer/);
    startBooking(booking, { actorId: actor, role: "customer", reason: "Opened" });
    expect(() =>
      transitionBooking(booking, {
        to: "CANCELLED",
        actorId: " ",
        role: "customer",
        reason: "Changed my mind",
      }),
    ).toThrow(/actor/);
    expect(() =>
      transitionBooking(booking, {
        to: "CANCELLED",
        actorId: actor,
        role: "customer",
        reason: " ",
      }),
    ).toThrow(/reason/);
    expect(() =>
      transitionBooking(booking, {
        to: "HOME" as BookingState["status"],
        actorId: actor,
        role: "customer",
        reason: "Nope",
      }),
    ).toThrow(/Unknown booking status/);
    expect(booking.status).toBe("PAYMENT_PENDING");
  });

  it("requires a new booking to start at payment pending with matching history", () => {
    expect(() =>
      assertBookingStatusWrite({
        isNew: true,
        status: "REQUESTED",
        statusHistory: [{ to: "REQUESTED" }],
        isModified: () => false,
      }),
    ).toThrow(/PAYMENT_PENDING/);
    expect(() =>
      assertBookingStatusWrite({
        isNew: false,
        status: "CONFIRMED",
        statusHistory: [{ to: "REQUESTED" }],
        $locals: { statusWrite: true },
        isModified: () => false,
      }),
    ).toThrow(/Status history/);
  });
});

describe("settings", () => {
  it("prices the booking fee from the stored basis points", () => {
    const settings = new Settings(initialSettings);
    const rentPaise = 80_000;
    expect(bookingFeePaise(rentPaise, settings.bookingFeeBps)).toBe(
      Math.round((rentPaise * settings.bookingFeeBps) / 10_000),
    );
    expect(bookingFeePaise(rentPaise, 0)).toBe(0);
  });

  it("holds a vehicle for the stored number of minutes", () => {
    const settings = new Settings(initialSettings);
    const start = new Date("2026-11-27T03:00:00.000Z");
    const expires = paymentHoldExpiresAt(start, settings.paymentHoldMinutes);
    expect(expires.getTime() - start.getTime()).toBe(
      settings.paymentHoldMinutes * 60_000,
    );
  });
});

describe("catalog schemas", () => {
  it("allows one lock per vehicle and time slot", () => {
    expect(SlotLock.schema.indexes()).toContainEqual([
      { vehicleId: 1, from: 1, to: 1 },
      { unique: true },
    ]);
  });

  it("indexes pickup locations as GeoJSON points", () => {
    const specs = pickupPointSchema.indexes().map(([fields]) => fields);
    expect(specs).toContainEqual({ location: "2dsphere" });
  });

  it("rejects a fractional price and a public photo URL", async () => {
    const vehicle = new Vehicle({
      partnerId: new Types.ObjectId(),
      pickupPointId: new Types.ObjectId(),
      type: "scooter",
      brand: "Honda",
      model: "Activa",
      registrationNumber: "AS16T9999",
      photos: ["https://example.com/activa.jpg"],
      pricePerHourPaise: 50.5,
      pricePerDayPaise: 50000,
      pricePerWeekPaise: 300000,
      depositPaise: 200000,
      includedKmPerDay: 80,
      extraKmRatePaise: 500,
      lateFeePerHourPaise: 5000,
      fuelRule: "same_level",
      status: "approved",
      isTestData: true,
    });
    await expect(vehicle.validate()).rejects.toMatchObject({
      errors: {
        pricePerHourPaise: expect.anything(),
        photos: expect.anything(),
      },
    });
  });

  it("requires consent before a licence can be stored", async () => {
    const licence = new DocumentRecord({
      ownerType: "partner",
      ownerId: new Types.ObjectId(),
      type: "rental_licence",
      fileKey: "test/seed/documents/missing-consent",
      expiresAt: new Date("2027-12-31T00:00:00.000Z"),
      reviewStatus: "pending",
      isTestData: true,
    });
    await expect(licence.validate()).rejects.toThrow(/consent/);
  });

  it("rejects a point that is not longitude then latitude", async () => {
    const point = new PickupPoint({
      partnerId: new Types.ObjectId(),
      name: "TEST shop",
      address: "Kokrajhar",
      location: { type: "Point", coordinates: [26.4, 200] },
      openingHours: [{ day: 1, closed: false, opens: "09:00", closes: "20:00" }],
      isTestData: true,
    });
    await expect(point.validate()).rejects.toMatchObject({
      errors: { "location.coordinates": expect.anything() },
    });
  });
});

describe("Kokrajhar seed", () => {
  const plan = buildSeedPlan();

  it("loads 3 test partners and 10 two-wheelers", () => {
    expect(plan.partners).toHaveLength(3);
    expect(plan.vehicles).toHaveLength(10);
    expect(plan.users.every((user) => user.isTestData)).toBe(true);
    expect(plan.partners.every((partner) => partner.shopName.startsWith("TEST"))).toBe(
      true,
    );
    expect(plan.vehicles.every((vehicle) => vehicle.isTestData)).toBe(true);
    expect(plan.pickupPoints.every((point) => point.isTestData)).toBe(true);
    expect(new Set(plan.vehicles.map((vehicle) => vehicle.type))).toEqual(
      new Set(["scooter", "bike"]),
    );
  });

  it("places every shop in Kokrajhar and keeps money in whole paise", () => {
    for (const point of plan.pickupPoints) {
      const longitude = point.location.coordinates[0];
      const latitude = point.location.coordinates[1];
      expect(longitude).toBeGreaterThan(90.2);
      expect(longitude).toBeLessThan(90.35);
      expect(latitude).toBeGreaterThan(26.35);
      expect(latitude).toBeLessThan(26.45);
      expect(point.address).toContain("Kokrajhar");
    }
    for (const vehicle of plan.vehicles) {
      expect(Number.isInteger(vehicle.pricePerHourPaise)).toBe(true);
      expect(Number.isInteger(vehicle.pricePerDayPaise)).toBe(true);
      expect(Number.isInteger(vehicle.depositPaise)).toBe(true);
      expect(vehicle.photos[0]?.startsWith("test/seed/")).toBe(true);
    }
  });

  it("gives each partner a consented rental licence and papers on every vehicle", () => {
    const licences = plan.documents.filter(
      (document) => document.type === "rental_licence",
    );
    expect(licences).toHaveLength(3);
    expect(licences.every((document) => document.consent?.givenAt instanceof Date)).toBe(
      true,
    );
    expect(
      plan.documents.filter((document) => document.ownerType === "vehicle"),
    ).toHaveLength(50);
  });
});
