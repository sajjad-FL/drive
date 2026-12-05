import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/auth/service.js";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { createBookingService } from "../src/domain/booking.js";
import { acceptDeadline } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import {
  startBooking,
  transitionBooking,
  type BookingState,
} from "../src/domain/booking-status.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { bookingFeePaise } from "../src/domain/money.js";
import { distanceMetres, quotePrice } from "../src/domain/price.js";
import { HttpError } from "../src/http/errors.js";
import { loadEnv } from "../src/config/env.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { guwahatiOpeningHours } from "../src/seed/guwahati.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const hour = 60 * 60_000;

describe("price quote", () => {
  it("never asks for an advance bigger than the trip price", () => {
    const pickupAt = new Date("2026-12-01T04:00:00.000Z");
    const quote = quotePrice({
      pickupAt,
      returnAt: new Date(pickupAt.getTime() + 24 * hour),
      pricePerDayPaise: 70_000,
      pricePerHalfDayPaise: 40_000,
      depositPaise: 100_000,
      distanceMetres: 0,
      bookingFeeBps: 0,
      deliveryFeePerKmPaise: 0,
    });
    expect(quote.partnerPayablePaise).toBe(70_000);
    expect(quote.depositPaise).toBe(70_000);
    expect(quote.lines.find((line) => line.code === "deposit")?.paise).toBe(70_000);
  });

  it("shows every line from the vehicle rates and the settings", () => {
    const settings = new Settings(initialSettings);
    const pickupAt = new Date("2026-12-01T04:00:00.000Z");
    const quote = quotePrice({
      pickupAt,
      returnAt: new Date(pickupAt.getTime() + 30 * hour),
      pricePerDayPaise: 50_000,
      pricePerHalfDayPaise: 30_000,
      depositPaise: 20_000,
      distanceMetres: 2_500,
      bookingFeeBps: settings.bookingFeeBps,
      deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
    });

    expect(quote.lines.map((line) => line.code)).toEqual([
      "rent",
      "delivery",
      "booking_fee",
      "partner_payable",
      "deposit",
    ]);
    // 30 hours: one day and a half day.
    expect(quote.rentPaise).toBe(80_000);
    expect(quote.rentDays).toBe(1);
    expect(quote.rentHours).toBe(12);
    expect(quote.lines[0]?.detail).toBe("1½ days");
    expect(quote.deliveryFeePaise).toBe(
      Math.round((2_500 * settings.deliveryFeePerKmPaise) / 1000),
    );
    expect(quote.bookingFeePaise).toBe(
      bookingFeePaise(quote.rentPaise, settings.bookingFeeBps),
    );
    expect(quote.partnerPayablePaise).toBe(
      quote.rentPaise - quote.bookingFeePaise + quote.deliveryFeePaise,
    );
    expect(quote.payNowPaise).toBe(quote.bookingFeePaise);
    // The advance is part of the rent, not added to what the shop collects.
    expect(quote.payAtPickupPaise).toBe(quote.partnerPayablePaise);
    expect(quote.lines.every((line) => Number.isInteger(line.paise))).toBe(true);

    const waived = quotePrice({
      pickupAt,
      returnAt: new Date(pickupAt.getTime() + 90 * 60_000),
      pricePerDayPaise: 50_000,
      depositPaise: 0,
      distanceMetres: 2_500,
      bookingFeeBps: 0,
      deliveryFeePerKmPaise: 0,
    });
    // 90 minutes is a half day, at half the day price when the shop sets none.
    expect(waived.rentHours).toBe(12);
    expect(waived.rentPaise).toBe(25_000);
    expect(waived.lines[0]?.detail).toBe("Half day");
    expect(waived.bookingFeePaise).toBe(0);
    expect(waived.deliveryFeePaise).toBe(0);
  });

  it("counts a started half day in full, and a half day never costs more than a day", () => {
    const settings = new Settings(initialSettings);
    const pickupAt = new Date("2026-12-01T04:00:00.000Z");
    const quote = quotePrice({
      pickupAt,
      returnAt: new Date(pickupAt.getTime() + 13 * hour),
      pricePerDayPaise: 50_000,
      pricePerHalfDayPaise: 60_000,
      depositPaise: 20_000,
      distanceMetres: 0,
      bookingFeeBps: settings.bookingFeeBps,
      deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
    });
    // 13 hours is past a half day, so it is a whole day.
    expect(quote.rentWeeks).toBe(0);
    expect(quote.rentDays).toBe(1);
    expect(quote.rentHours).toBe(0);
    expect(quote.rentPaise).toBe(50_000);
    const half = quotePrice({
      pickupAt,
      returnAt: new Date(pickupAt.getTime() + 12 * hour),
      pricePerDayPaise: 50_000,
      pricePerHalfDayPaise: 60_000,
      depositPaise: 0,
      distanceMetres: 0,
      bookingFeeBps: 0,
      deliveryFeePerKmPaise: 0,
    });
    expect(half.rentPaise).toBe(50_000);
    expect(quote.bookingFeePaise).toBe(
      bookingFeePaise(quote.rentPaise, settings.bookingFeeBps),
    );
    expect(quote.lines.find((line) => line.code === "delivery")).toMatchObject({
      detail: "Collect at the shop",
      paise: 0,
    });
    expect(quote.payNowPaise).toBe(quote.bookingFeePaise);
  });

  it("rejects a reversed trip and a fractional distance", () => {
    const settings = new Settings(initialSettings);
    const pickupAt = new Date("2026-12-01T04:00:00.000Z");
    const rates = {
      pickupAt,
      returnAt: pickupAt,
      pricePerHourPaise: 10_000,
      pricePerDayPaise: 50_000,
      pricePerWeekPaise: 300_000,
      depositPaise: 0,
      distanceMetres: 0,
      bookingFeeBps: settings.bookingFeeBps,
      deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
    };
    expect(() => quotePrice(rates)).toThrow(/Return must be after pickup/);
    expect(() =>
      quotePrice({
        ...rates,
        returnAt: new Date(pickupAt.getTime() + hour),
        distanceMetres: 1.5,
      }),
    ).toThrow(/Distance/);
    expect(
      distanceMetres(
        { latitude: 26.4, longitude: 90.27 },
        { latitude: 26.4, longitude: 90.27 },
      ),
    ).toBe(0);
  });

  it("starts the accept timer at opening when the shop is closed", () => {
    const settings = new Settings(initialSettings);
    const hours = guwahatiOpeningHours();
    const open = new Date("2026-11-30T04:30:00.000Z");
    expect(
      acceptDeadline(open, settings.partnerAcceptMinutes, hours).getTime() -
        open.getTime(),
    ).toBe(settings.partnerAcceptMinutes * 60_000);

    const opens = hours.find((row) => row.day === 1)?.opens;
    if (!opens) throw new Error("missing opening time");
    const mondayOpen = new Date(`2026-11-30T${opens}:00+05:30`);
    const sunday = new Date("2026-11-29T04:00:00.000Z");
    expect(
      acceptDeadline(sunday, settings.partnerAcceptMinutes, hours).getTime() -
        mondayOpen.getTime(),
    ).toBe(settings.partnerAcceptMinutes * 60_000);
  });
});

describe("booking status roles", () => {
  it("lets only the allowed role make each move", () => {
    const pending: BookingState = {
      status: "PAYMENT_PENDING",
      statusHistory: [],
      $locals: {},
    };
    startBooking(pending, { actorId: "customer-1", role: "customer", reason: "Opened" });
    expect(() =>
      transitionBooking(pending, {
        to: "REQUESTED",
        actorId: "partner-1",
        role: "partner",
        reason: "Paid",
      }),
    ).toThrow(HttpError);
    transitionBooking(pending, {
      to: "REQUESTED",
      actorId: "customer-1",
      role: "system",
      reason: "Booking fee captured",
    });
    expect(() =>
      transitionBooking(pending, {
        to: "CONFIRMED",
        actorId: "customer-1",
        role: "customer",
        reason: "I accept",
      }),
    ).toThrow(/customer cannot/);
    transitionBooking(pending, {
      to: "CONFIRMED",
      actorId: "partner-1",
      role: "partner",
      reason: "Partner accepted",
    });
    expect(pending.status).toBe("CONFIRMED");
    expect(pending.statusHistory.at(-1)?.reason).toBe("Partner accepted");
  });
});

describe("booking service", () => {
  it("locks the slot, keeps the quoted price, and refuses an overlap", async () => {
    const { service, store, settings, customer } = ready();
    const pickupAt = new Date("2026-12-01T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + 2 * hour);
    const created = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt,
        delivery: { latitude: 26.45, longitude: 90.27 },
      },
      pickupAt,
    );

    const metres = distanceMetres(
      { latitude: 26.4, longitude: 90.27 },
      { latitude: 26.45, longitude: 90.27 },
    );
    expect(created.status).toBe("PAYMENT_PENDING");
    expect(created.price.deliveryFeePaise).toBe(
      Math.round((metres * settings.deliveryFeePerKmPaise) / 1000),
    );
    expect(store.bookings[0]?.priceSnapshot.rentPaise).toBe(created.price.rentPaise);
    expect(store.bookings[0]?.priceSnapshot.bookingFeePaise).toBe(
      created.price.bookingFeePaise,
    );
    expect(store.bookings[0]?.priceSnapshot.partnerPayablePaise).toBe(
      created.price.partnerPayablePaise,
    );
    expect(store.locks).toHaveLength(1);
    expect(created.holdExpiresAt?.getTime()).toBe(
      pickupAt.getTime() + settings.paymentHoldMinutes * 60_000,
    );

    await expect(
      service.create(
        customer,
        {
          vehicleId: "vehicle-1",
          pickupAt: new Date(
            returnAt.getTime() + settings.bookingGapMinutes * 60_000 - 60_000,
          ),
          returnAt: new Date(
            returnAt.getTime() + settings.bookingGapMinutes * 60_000 + hour,
          ),
        },
        pickupAt,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const clear = new Date(returnAt.getTime() + settings.bookingGapMinutes * 60_000);
    const second = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt: clear,
        returnAt: new Date(clear.getTime() + hour),
      },
      pickupAt,
    );
    expect(second.status).toBe("PAYMENT_PENDING");
  });

  it("lists a customer's own bookings and hides them from someone else", async () => {
    const { service, customer } = ready();
    const pickupAt = new Date("2026-12-05T04:30:00.000Z");
    const created = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt: new Date(pickupAt.getTime() + hour),
      },
      pickupAt,
    );
    const mine = await service.listMine(customer);
    expect(mine.map((row) => row.id)).toEqual([created.id]);
    expect(mine[0]?.vehicleId).toBe("vehicle-1");
    const other: Actor = {
      userId: "customer-2",
      role: "customer",
      phone: "+910000000002",
    };
    expect(await service.listMine(other)).toEqual([]);
    await expect(service.openFor(other, created.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const opened = await service.openFor(customer, created.id);
    expect(opened.id).toBe(created.id);
    expect(opened.price.payNowPaise).toBe(created.price.payNowPaise);
  });

  it("shows a partner their own queue and hides another shop", async () => {
    const { service, store, customer, partner, settings } = ready();
    const pickupAt = new Date("2026-12-07T04:30:00.000Z");
    const created = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt: new Date(pickupAt.getTime() + hour),
      },
      pickupAt,
    );
    await store.transaction(async (ops) => {
      await ops.insertReview({
        bookingId: created.id,
        customerId: customer.userId,
        partnerId: "partner-1",
        vehicleId: "vehicle-1",
        rating: 5,
        comment: "Quiet scooter",
      });
    });
    const queue = await service.queueFor(partner, "partner-1");
    expect(queue.bookings.map((row) => row.id)).toEqual([created.id]);
    expect(queue.bookings[0]?.price.bookingFeePaise).toBe(created.price.bookingFeePaise);
    expect(queue.reviews).toEqual([
      { rating: 5, comment: "Quiet scooter", vehicleId: "vehicle-1" },
    ]);
    expect(queue.handoverPhotoMin).toBe(settings.handoverPhotoMin);
    expect(queue.documentWarnDays).toEqual(settings.documentWarnDays);
    const other: Actor = {
      userId: "partner-2",
      role: "partner",
      phone: "+910000000098",
    };
    await expect(service.queueFor(other, "partner-1")).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(service.queueFor(customer, "partner-1")).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("shows an admin today's requests, settings, and coupons", async () => {
    const { service, customer, settings } = ready();
    const admin: Actor = { userId: "admin-1", role: "admin", phone: "+919100000009" };
    const pickupAt = new Date("2026-12-07T03:30:00.000Z");
    const later = new Date("2026-12-08T03:30:00.000Z");
    const created = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt: new Date(pickupAt.getTime() + hour),
      },
      pickupAt,
    );
    const other = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt: later,
        returnAt: new Date(later.getTime() + hour),
      },
      pickupAt,
    );
    await service.markFeeCaptured(created.id, pickupAt);
    const coupon = await service.issueCoupon(admin, {
      customerId: customer.userId,
      amountPaise: created.price.bookingFeePaise,
      reason: "Partner cancelled",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });
    const board = await service.adminBoard(admin, pickupAt);
    expect(board.todayPickupIds).toContain(created.id);
    expect(board.todayPickupIds).not.toContain(other.id);
    expect(board.bookings.find((row) => row.id === created.id)?.status).toBe("REQUESTED");
    expect(board.settings.handoverPhotoMin).toBe(settings.handoverPhotoMin);
    expect(board.settings.documentWarnDays).toEqual(settings.documentWarnDays);
    expect(board.coupons.map((row) => row.code)).toContain(coupon.code);
    expect(board.reports.revenuePaise).toBe(created.price.bookingFeePaise);
    await expect(
      service.saveSettings(admin, { ...settings, bookingFeeBps: 10_001 }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.adminBoard(customer, pickupAt)).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(
      service.issueCoupon(customer, {
        customerId: customer.userId,
        amountPaise: created.price.bookingFeePaise,
        reason: "No",
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("rolls back when the same vehicle and time slot is locked twice", async () => {
    const { store } = ready();
    const from = new Date("2026-12-01T04:00:00.000Z");
    const to = new Date("2026-12-01T06:00:00.000Z");
    await expect(
      store.transaction(async (ops) => {
        await ops.insertLock({
          vehicleId: "vehicle-1",
          from,
          to,
          expiresAt: to,
          purpose: "blocked",
        });
        await ops.insertLock({
          vehicleId: "vehicle-1",
          from,
          to,
          expiresAt: to,
          purpose: "payment_hold",
        });
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(store.locks).toHaveLength(0);
  });

  it("frees an expired hold through the state machine", async () => {
    const { service, store, customer } = ready();
    const pickupAt = new Date("2026-12-03T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + hour);
    const now = new Date("2026-12-02T04:30:00.000Z");
    const first = await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      now,
    );
    const held = store.bookings.find((row) => row.id === first.id);
    const lock = store.locks[0];
    if (!held || !lock) throw new Error("missing hold");
    held.holdExpiresAt = new Date(now.getTime() - 1_000);
    lock.expiresAt = new Date(now.getTime() - 1_000);

    const second = await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      now,
    );
    expect(held.status).toBe("EXPIRED");
    expect(second.status).toBe("PAYMENT_PENDING");
    expect(store.locks.some((row) => row.bookingId === first.id)).toBe(false);
  });

  it("lets the owning partner accept or reject, and a rejection refunds the fee", async () => {
    const { service, store, settings, customer, partner } = ready();
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + 2 * hour);
    const created = await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      pickupAt,
    );
    const requested = await service.markFeeCaptured(created.id, pickupAt);
    expect(requested.status).toBe("REQUESTED");
    expect(requested.acceptBy?.getTime()).toBe(
      pickupAt.getTime() + settings.partnerAcceptMinutes * 60_000,
    );

    await expect(service.accept(customer, created.id, pickupAt)).rejects.toMatchObject({
      statusCode: 403,
    });
    const stranger: Actor = {
      userId: "other-partner",
      role: "partner",
      phone: "+910000000002",
    };
    await expect(service.accept(stranger, created.id, pickupAt)).rejects.toMatchObject({
      statusCode: 403,
    });

    const rejected = await service.reject(
      partner,
      created.id,
      "No helmet in stock",
      pickupAt,
    );
    expect(rejected.status).toBe("REJECTED");
    expect(store.locks).toHaveLength(0);
    expect(store.refunds[0]?.amountPaise).toBe(created.price.bookingFeePaise);
    expect(store.refunds[0]?.amountPaise).toBe(
      bookingFeePaise(created.price.rentPaise, settings.bookingFeeBps),
    );

    const again = await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      pickupAt,
    );
    const paid = await service.markFeeCaptured(again.id, pickupAt);
    const accepted = await service.accept(
      partner,
      paid.id,
      pickupAt,
      "Ready at the shop",
    );
    expect(accepted.status).toBe("CONFIRMED");
    expect(store.locks.find((row) => row.bookingId === again.id)?.purpose).toBe(
      "reserved",
    );
  });

  it("with no payments, sends a free booking straight to the dealer", async () => {
    const { store, customer, partner } = ready();
    // No papers and no customer licence: the dealer checks at pickup.
    store.papers.length = 0;
    store.licences.length = 0;
    const service = createBookingService(store, { collectFee: false });
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + 2 * hour);
    const created = await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      pickupAt,
    );

    expect(created.status).toBe("REQUESTED");
    expect(created.price.payNowPaise).toBe(0);
    expect(created.price.bookingFeePaise).toBe(0);
    expect(created.price.lines.map((line) => line.code)).not.toContain("booking_fee");
    expect(store.payments).toHaveLength(0);
    expect(store.locks[0]?.expiresAt.getTime()).toBe(returnAt.getTime());

    const rejected = await service.reject(partner, created.id, "Booked already", pickupAt);
    expect(rejected.status).toBe("REJECTED");
    expect(store.refunds).toHaveLength(0);
  });

  it("uses a zero gap from settings instead of a fixed buffer", async () => {
    const { service, customer } = ready(0);
    const pickupAt = new Date("2026-12-05T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + hour);
    await service.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      pickupAt,
    );
    const next = await service.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt: new Date(returnAt.getTime() + 60_000),
        returnAt: new Date(returnAt.getTime() + hour),
      },
      pickupAt,
    );
    expect(next.status).toBe("PAYMENT_PENDING");
  });
});

describe("booking HTTP", () => {
  const stack = testCatalog(env);
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  it("requires a signed-in customer or partner", async () => {
    const quote = await request(app).post("/bookings/quote").send({});
    expect(quote.status).toBe(401);
    const created = await request(app).post("/bookings").send({});
    expect(created.status).toBe(401);
    const listed = await request(app).get("/bookings");
    expect(listed.status).toBe(401);
    const one = await request(app).get("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(one.status).toBe(401);
    const accepted = await request(app)
      .post("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/accept")
      .send({});
    expect(accepted.status).toBe(401);
    const desk = await request(app).get("/partner/desk");
    expect(desk.status).toBe(401);
    const admin = await request(app).get("/admin/desk");
    expect(admin.status).toBe(401);
  });
});

function ready(gapMinutes?: number) {
  const settings = new Settings(initialSettings);
  if (gapMinutes !== undefined) settings.bookingGapMinutes = gapMinutes;
  const priced = priceSettings(settings);
  const store = new MemoryBookingStore(priced);
  const expiresAt = new Date("2027-12-31T00:00:00.000Z");
  store.partners.push({
    id: "partner-1",
    userId: "partner-user",
    verificationStatus: "approved",
  });
  store.vehicles.push({
    id: "vehicle-1",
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
  store.pickups.push({
    id: "point-1",
    partnerId: "partner-1",
    latitude: 26.4,
    longitude: 90.27,
    openingHours: guwahatiOpeningHours(),
  });
  store.papers.push(
    ...VEHICLE_PAPERS.map((type) => ({
      ownerId: "vehicle-1",
      scope: "vehicle" as const,
      type,
      reviewStatus: "approved",
      expiresAt,
    })),
    {
      ownerId: "partner-1",
      scope: "partner" as const,
      type: "rental_licence",
      reviewStatus: "approved",
      expiresAt,
    },
  );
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
  return {
    service: createBookingService(store),
    store,
    settings: priced,
    customer,
    partner,
  };
}

function priceSettings(settings: Settings): PriceSettings {
  return {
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
}
