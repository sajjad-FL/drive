import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/auth/service.js";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import { transitionBooking } from "../src/domain/booking-status.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { quotePrice } from "../src/domain/price.js";
import { createTripService } from "../src/domain/trip.js";
import { loadEnv } from "../src/config/env.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { guwahatiOpeningHours } from "../src/seed/guwahati.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { createHandoverPhotos } from "../src/storage/handover-photos.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const hour = 60 * 60_000;

describe("trip changes", () => {
  it("refunds a customer cancel from the stored hours and keep rate", async () => {
    const { trips, bookings, customer, partner, settings, store } = world();
    const early = await confirmed(bookings, store, customer, partner);
    const earlyAt = new Date(
      early.pickupAt.getTime() - settings.fullRefundCancelHours * hour,
    );
    const full = await trips.cancel(customer, early.id, earlyAt);
    expect(full.refundPaise).toBe(early.feePaise);
    expect(full.status).toBe("CANCELLED");

    const lateTrip = await confirmed(bookings, store, customer, partner);
    const late = await trips.cancel(
      customer,
      lateTrip.id,
      new Date(earlyAt.getTime() + 1),
    );
    const kept = Math.round((lateTrip.feePaise * settings.lateCancelKeepFeeBps) / 10_000);
    expect(late.refundPaise).toBe(lateTrip.feePaise - kept);
    expect(store.locks.some((lock) => lock.bookingId === lateTrip.id)).toBe(false);
  });

  it("gives a full refund, a coupon, and a warning when the partner cancels", async () => {
    const { trips, bookings, customer, partner, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const result = await trips.cancel(partner, trip.id, trip.now);
    expect(result.refundPaise).toBe(trip.feePaise);
    expect(store.coupons[0]?.amountPaise).toBe(trip.feePaise);
    expect(store.partners[0]?.warningCount).toBe(1);
    await expect(trips.cancel(customer, "missing", trip.now)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("allows one free date change before the stored cutoff when the vehicle is free", async () => {
    const { trips, bookings, customer, partner, settings, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const shift = 3 * 24 * hour;
    let pickupAt = trip.pickupAt;
    let returnAt = trip.returnAt;
    for (let used = 0; used < settings.freeDateChangeCount; used += 1) {
      const moved = await trips.changeDates(
        customer,
        trip.id,
        {
          pickupAt: new Date(pickupAt.getTime() + shift),
          returnAt: new Date(returnAt.getTime() + shift),
        },
        trip.now,
      );
      pickupAt = moved.pickupAt;
      returnAt = moved.returnAt;
    }
    expect(store.locks.find((lock) => lock.bookingId === trip.id)?.to.toISOString()).toBe(
      returnAt.toISOString(),
    );
    await expect(
      trips.changeDates(
        customer,
        trip.id,
        {
          pickupAt: new Date(pickupAt.getTime() + shift),
          returnAt: new Date(returnAt.getTime() + shift),
        },
        trip.now,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const soon = await confirmed(bookings, store, customer, partner);
    await expect(
      trips.changeDates(
        customer,
        soon.id,
        {
          pickupAt: new Date(soon.pickupAt.getTime() + shift),
          returnAt: new Date(soon.returnAt.getTime() + shift),
        },
        new Date(soon.pickupAt.getTime() - settings.freeDateChangeMinHours * hour + 1),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("extends a trip only when the vehicle is free and the extra fee is paid", async () => {
    const { trips, bookings, customer, partner, store, charges } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    await ride(store, trip.id, partner, trip.now);
    // A day more, back at the same time when the shop is open: the rent goes up.
    const later = new Date(trip.returnAt.getTime() + 24 * hour);
    const quote = quotePrice({
      pickupAt: trip.pickupAt,
      returnAt: later,
      pricePerDayPaise: trip.snapshot.pricePerDayPaise,
      pricePerHalfDayPaise: trip.snapshot.pricePerHalfDayPaise,
      depositPaise: trip.snapshot.depositPaise,
      distanceMetres: trip.snapshot.deliveryDistanceMetres,
      bookingFeeBps: trip.snapshot.bookingFeeBps,
      deliveryFeePerKmPaise: trip.snapshot.deliveryFeePerKmPaise,
    });
    const pending = await trips.requestExtension(customer, trip.id, later, trip.now);
    expect(pending.feePaise).toBe(quote.bookingFeePaise - trip.snapshot.bookingFeePaise);
    expect(charges).toEqual([pending.feePaise]);
    expect(store.bookings.find((row) => row.id === trip.id)?.returnAt.toISOString()).toBe(
      trip.returnAt.toISOString(),
    );
    const applied = await trips.applyPaidExtension(
      trip.id,
      pending.feePaise,
      "pay_extra",
      trip.now,
    );
    expect(applied.returnAt.toISOString()).toBe(later.toISOString());
    expect(
      store.bookings.find((row) => row.id === trip.id)?.priceSnapshot.bookingFeePaise,
    ).toBe(trip.snapshot.bookingFeePaise + pending.feePaise);

    const blocked = await confirmed(bookings, store, customer, partner, 7 * 24 * hour);
    await ride(store, blocked.id, partner, blocked.now);
    const blockedReturn = new Date(blocked.returnAt.getTime() + hour);
    store.locks.push({
      id: "lock_block",
      vehicleId: "vehicle-1",
      from: blocked.returnAt,
      to: blockedReturn,
      expiresAt: blockedReturn,
      purpose: "blocked",
    });
    await expect(
      trips.requestExtension(customer, blocked.id, blockedReturn, blocked.now),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("records a breakdown, then offers a replacement or unused time after the fix window", async () => {
    const { trips, bookings, customer, partner, settings, store, storage } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    await ride(store, trip.id, partner, trip.pickupAt);
    const key = await photo(storage, partner.userId, "break");
    await trips.reportBreakdown(
      partner,
      trip.id,
      { latitude: 26.4, longitude: 90.27, photoKey: key },
      trip.pickupAt,
    );
    await expect(
      trips.callBreakdown(
        partner,
        trip.id,
        new Date(trip.pickupAt.getTime() + settings.breakdownCallMinutes * 60_000 + 1),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
    const called = await trips.callBreakdown(partner, trip.id, trip.pickupAt);
    expect(called.calledAt.toISOString()).toBe(trip.pickupAt.toISOString());
    const tooSoon = new Date(
      trip.pickupAt.getTime() + settings.breakdownFixHours * hour - 1,
    );
    await expect(
      trips.replaceVehicle(partner, trip.id, "vehicle-2", tooSoon),
    ).rejects.toMatchObject({ statusCode: 409 });

    const ready = new Date(trip.pickupAt.getTime() + settings.breakdownFixHours * hour);
    const replaced = await trips.replaceVehicle(partner, trip.id, "vehicle-2", ready);
    expect(replaced.vehicleId).toBe("vehicle-2");
    expect(store.locks.find((lock) => lock.bookingId === trip.id)?.vehicleId).toBe(
      "vehicle-2",
    );

    const other = await confirmed(bookings, store, customer, partner, 7 * 24 * hour);
    await ride(store, other.id, partner, other.pickupAt);
    const otherKey = await photo(storage, customer.userId, "other");
    await trips.reportBreakdown(
      customer,
      other.id,
      { latitude: 26.41, longitude: 90.28, photoKey: otherKey },
      other.pickupAt,
    );
    const refund = await trips.refundUnusedTime(
      partner,
      other.id,
      new Date(other.pickupAt.getTime() + settings.breakdownFixHours * hour),
    );
    expect(refund.refundPaise).toBe(other.feePaise);
    expect(refund.partnerPaise).toBe(other.snapshot.partnerPayablePaise);
    expect(refund.status).toBe("CANCELLED");
  });

  it("shares an SOS, records a dispute, and allows one review after completion", async () => {
    const { trips, bookings, customer, partner, store, storage, shared, admin } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    await ride(store, trip.id, partner, trip.now);
    const sos = await trips.sos(
      customer,
      trip.id,
      { latitude: 26.4, longitude: 90.27 },
      trip.now,
    );
    expect(sos.status).toBe("INCIDENT");
    expect(shared).toEqual([
      { bookingId: trip.id, partnerId: "partner-1", location: "26.4, 90.27" },
    ]);
    const evidence = await photo(storage, customer.userId, "evidence");
    const dispute = await trips.openDispute(
      customer,
      trip.id,
      { reason: "The replacement was late", evidenceKeys: [evidence] },
      trip.now,
    );
    expect(dispute.status).toBe("DISPUTED");
    const decided = await trips.decideDispute(
      admin,
      trip.id,
      { outcome: "completed", resolution: "Fee stands" },
      trip.now,
    );
    expect(decided.status).toBe("COMPLETED");
    await expect(
      trips.review(partner, trip.id, { rating: 5, comment: "" }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await trips.review(customer, trip.id, { rating: 4, comment: "Smooth" });
    await expect(
      trips.review(customer, trip.id, { rating: 5, comment: "Again" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(store.reviews).toHaveLength(1);
    // The booking shows the sent review, so the page can lock the form.
    const seen = await bookings.openFor(customer, trip.id);
    expect(seen.review).toEqual({ rating: 4, comment: "Smooth" });
  });
});

describe("trip HTTP", () => {
  const stack = testCatalog(env);
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  it("requires a signed-in user", async () => {
    const id = "aaaaaaaaaaaaaaaaaaaaaaaa";
    const cancel = await request(app).post(`/bookings/${id}/cancel`).send({});
    const sos = await request(app).post(`/bookings/${id}/sos`).send({});
    const review = await request(app).post(`/bookings/${id}/review`).send({});
    expect(cancel.status).toBe(401);
    expect(sos.status).toBe(401);
    expect(review.status).toBe(401);
  });
});

async function confirmed(
  bookings: ReturnType<typeof createBookingService>,
  store: MemoryBookingStore,
  customer: Actor,
  partner: Actor,
  shiftMs = 0,
) {
  const now = new Date("2026-11-30T04:30:00.000Z");
  const pickupAt = new Date(new Date("2026-12-04T04:30:00.000Z").getTime() + shiftMs);
  const returnAt = new Date(pickupAt.getTime() + 2 * hour);
  const created = await bookings.create(
    customer,
    { vehicleId: "vehicle-1", pickupAt, returnAt },
    now,
  );
  await bookings.markFeeCaptured(created.id, now);
  await bookings.accept(partner, created.id, now);
  const snapshot = store.bookings.find((row) => row.id === created.id)?.priceSnapshot;
  if (!snapshot) throw new Error("missing price");
  return {
    ...created,
    now,
    pickupAt,
    returnAt,
    feePaise: snapshot.bookingFeePaise,
    snapshot,
  };
}

async function ride(
  store: MemoryBookingStore,
  bookingId: string,
  partner: Actor,
  at: Date,
) {
  await store.transaction(async (ops) => {
    const booking = await ops.booking(bookingId);
    if (!booking) throw new Error("missing booking");
    transitionBooking(booking, {
      to: "ON_TRIP",
      actorId: partner.userId,
      role: "partner",
      reason: "Handover recorded",
      at,
    });
    await ops.saveBooking(booking);
  });
}

async function photo(storage: MemoryObjectStorage, userId: string, name: string) {
  const key = `documents/${userId}/${name}.jpg`;
  await storage.write("private", key, Buffer.from("jpeg"), "image/jpeg");
  return key;
}

function world() {
  const settings = new Settings(initialSettings);
  const priced: PriceSettings = {
    bookingFeeBps: settings.bookingFeeBps,
    paymentHoldMinutes: settings.paymentHoldMinutes,
    partnerAcceptMinutes: settings.partnerAcceptMinutes,
    bookingGapMinutes: settings.bookingGapMinutes,
    fullRefundCancelHours: settings.fullRefundCancelHours,
    lateCancelKeepFeeBps: settings.lateCancelKeepFeeBps,
    freeDateChangeMinHours: settings.freeDateChangeMinHours,
    freeDateChangeCount: settings.freeDateChangeCount,
    breakdownCallMinutes: settings.breakdownCallMinutes,
    breakdownFixHours: settings.breakdownFixHours,
    noShowAfterHours: settings.noShowAfterHours,
    handoverPhotoMin: settings.handoverPhotoMin,
    documentWarnDays: [...settings.documentWarnDays],
    pickupReminderHours: settings.pickupReminderHours,
    readyReplyMinutes: settings.readyReplyMinutes,
    deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
    carsEnabled: settings.carsEnabled,
    idDocumentRetentionDays: settings.idDocumentRetentionDays,
  };
  const store = new MemoryBookingStore(priced);
  const expiresAt = new Date("2027-12-31T00:00:00.000Z");
  store.partners.push({
    id: "partner-1",
    userId: "partner-user",
    verificationStatus: "approved",
  });
  for (const id of ["vehicle-1", "vehicle-2"]) {
    store.vehicles.push({
      id,
      partnerId: "partner-1",
      pickupPointId: "point-1",
      type: "scooter",
      status: "approved",
      listed: true,
      pricePerHourPaise: 10_000,
      pricePerDayPaise: 50_000,
      pricePerWeekPaise: 300_000,
      depositPaise: 20_000,
      includedKmPerDay: 80,
      extraKmRatePaise: 500,
      lateFeePerHourPaise: 2_000,
    });
    store.papers.push(
      ...VEHICLE_PAPERS.map((type) => ({
        ownerId: id,
        scope: "vehicle" as const,
        type,
        reviewStatus: "approved",
        expiresAt,
      })),
    );
  }
  store.papers.push({
    ownerId: "partner-1",
    scope: "partner",
    type: "rental_licence",
    reviewStatus: "approved",
    expiresAt,
  });
  store.pickups.push({
    id: "point-1",
    partnerId: "partner-1",
    latitude: 26.4,
    longitude: 90.27,
    openingHours: guwahatiOpeningHours(),
  });
  store.licences.push({
    userId: "customer-1",
    vehicleTypes: ["scooter"],
    reviewStatus: "approved",
    expiresAt,
  });
  const customer: Actor = {
    userId: "customer-1",
    role: "customer",
    phone: "+910000000001",
  };
  const partner: Actor = {
    userId: "partner-user",
    role: "partner",
    phone: "+910000000099",
  };
  const admin: Actor = { userId: "admin-1", role: "admin", phone: "+910000000003" };
  const storage = new MemoryObjectStorage();
  const charges: number[] = [];
  const shared: { bookingId: string; partnerId: string; location: string }[] = [];
  const trips = createTripService({
    store,
    photos: createHandoverPhotos(storage),
    alerts: {
      async shareSos(input) {
        shared.push(input);
      },
    },
    charge: async (_actor, _bookingId, amountPaise) => {
      charges.push(amountPaise);
      return { keyId: "test", orderId: "order_test", amountPaise, currency: "INR" };
    },
  });
  return {
    trips,
    bookings: createBookingService(store),
    customer,
    partner,
    admin,
    settings,
    store,
    storage,
    charges,
    shared,
  };
}
