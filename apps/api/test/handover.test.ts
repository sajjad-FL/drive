import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/auth/service.js";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { createHandoverService, type PickupInput } from "../src/domain/handover.js";
import { rentedDays } from "../src/domain/settlement.js";
import { loadEnv } from "../src/config/env.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { guwahatiOpeningHours } from "../src/seed/guwahati.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { createHandoverPhotos } from "../src/storage/handover-photos.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const hour = 60 * 60_000;

describe("handover and return", () => {
  it("requires the licence, the stored photo count, the locked money, and the customer code", async () => {
    const { handovers, bookings, customer, partner, settings, storage, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const code = await handovers.issueCode(customer, trip.id, trip.now);
    const again = await handovers.issueCode(customer, trip.id, trip.now);
    expect(again.code).toBe(code.code);
    await expect(handovers.issueCode(partner, trip.id, trip.now)).rejects.toMatchObject({
      statusCode: 404,
    });

    const short = photos(storage, settings.handoverPhotoMin - 1);
    await expect(
      handovers.pickup(partner, trip.id, body(trip, code.code, short), trip.now),
    ).rejects.toMatchObject({ statusCode: 400 });

    const keys = photos(storage, settings.handoverPhotoMin);
    await expect(
      handovers.pickup(
        partner,
        trip.id,
        {
          ...body(trip, code.code, keys),
          balancePaise: trip.price.partnerPayablePaise + 1,
        },
        trip.now,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      handovers.pickup(partner, trip.id, body(trip, "000000", keys), trip.now),
    ).rejects.toMatchObject({ statusCode: 400 });
    const started = await handovers.pickup(
      partner,
      trip.id,
      body(trip, code.code, keys),
      trip.now,
    );
    expect(started.status).toBe("ON_TRIP");
    await expect(
      handovers.pickup(customer, trip.id, body(trip, code.code, keys), trip.now),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("locks the handover code after the stored number of wrong attempts", async () => {
    const { handovers, bookings, customer, partner, settings, storage, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const code = await handovers.issueCode(customer, trip.id, trip.now);
    const keys = photos(storage, settings.handoverPhotoMin);
    for (let attempt = 0; attempt < env.OTP_MAX_ATTEMPTS - 1; attempt += 1) {
      await expect(
        handovers.pickup(partner, trip.id, body(trip, "000000", keys), trip.now),
      ).rejects.toMatchObject({ statusCode: 400 });
    }
    await expect(
      handovers.pickup(partner, trip.id, body(trip, "000000", keys), trip.now),
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      handovers.pickup(partner, trip.id, body(trip, code.code, keys), trip.now),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("bills a late hour from the locked rate, and no kilometres, then the customer completes or disputes", async () => {
    const { handovers, bookings, customer, partner, settings, storage, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const code = await handovers.issueCode(customer, trip.id, trip.now);
    const keys = photos(storage, settings.handoverPhotoMin);
    await handovers.pickup(partner, trip.id, body(trip, code.code, keys), trip.now);

    const allowance = trip.snapshot.includedKmPerDay * rentedDays(trip.snapshot);
    const extraKm = 3;
    const damagePaise = 2_500;
    const returnedAt = new Date(trip.returnAt.getTime() + 60_000);
    const damageKey = photos(storage, 1, "damage")[0] ?? "";
    const bill = await handovers.returnVehicle(
      partner,
      trip.id,
      {
        photoKeys: photos(storage, 1, "return"),
        odometerKm: 1_000 + allowance + extraKm,
        fuelNote: "half",
        damage: [
          {
            description: "Broken mirror",
            amountPaise: damagePaise,
            photoKeys: [damageKey],
          },
        ],
      },
      returnedAt,
    );
    // Kilometres are recorded, but rent is by the day: driving more costs nothing extra.
    expect(bill.drivenKm).toBe(allowance + extraKm);
    expect(bill.extraKm).toBe(0);
    expect(bill.lines.some((line) => line.code === "extra_km")).toBe(false);
    expect(bill.lines.find((line) => line.code === "late_fee")?.paise).toBe(
      trip.snapshot.lateFeePerHourPaise,
    );
    expect(bill.lines.find((line) => line.code === "damage")?.paise).toBe(damagePaise);
    expect(bill.depositRefundPaise).toBe(trip.price.depositPaise);
    expect(bill.chargesPaise).toBe(trip.snapshot.lateFeePerHourPaise + damagePaise);
    expect(bill.status).toBe("RETURNED");

    await expect(
      handovers.returnVehicle(
        partner,
        trip.id,
        {
          photoKeys: keys,
          odometerKm: 1,
          fuelNote: "empty",
          damage: [],
        },
        returnedAt,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const seen = await handovers.bill(customer, trip.id);
    expect(seen.chargesPaise).toBe(bill.chargesPaise);
    const done = await handovers.decide(
      customer,
      trip.id,
      { decision: "accept", depositRefundConfirmed: true },
      returnedAt,
    );
    expect(done.status).toBe("COMPLETED");
    await expect(
      handovers.decide(
        partner,
        trip.id,
        { decision: "accept", depositRefundConfirmed: true },
        returnedAt,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("lets the customer dispute the bill instead of completing it", async () => {
    const { handovers, bookings, customer, partner, settings, storage, store } = world();
    const trip = await confirmed(bookings, store, customer, partner);
    const code = await handovers.issueCode(customer, trip.id, trip.now);
    await handovers.pickup(
      partner,
      trip.id,
      body(trip, code.code, photos(storage, settings.handoverPhotoMin)),
      trip.now,
    );
    await handovers.returnVehicle(
      partner,
      trip.id,
      {
        photoKeys: photos(storage, 1, "back"),
        odometerKm: 1_000,
        fuelNote: "full",
        damage: [],
      },
      trip.returnAt,
    );
    const disputed = await handovers.decide(
      customer,
      trip.id,
      { decision: "dispute", reason: "The scratch was already there" },
      trip.returnAt,
    );
    expect(disputed.status).toBe("DISPUTED");
  });
});

describe("handover HTTP", () => {
  const stack = testCatalog(env);
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  it("requires a signed-in user", async () => {
    const code = await request(app).post(
      "/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/handover-code",
    );
    const handover = await request(app)
      .post("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/handover")
      .send({});
    const returned = await request(app)
      .post("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/return")
      .send({});
    const bill = await request(app).get("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/bill");
    expect(code.status).toBe(401);
    expect(handover.status).toBe(401);
    expect(returned.status).toBe(401);
    expect(bill.status).toBe(401);
  });
});

function body(
  trip: { price: { partnerPayablePaise: number; depositPaise: number } },
  otp: string,
  photoKeys: string[],
): PickupInput {
  return {
    licenceSeen: true,
    photoKeys,
    odometerKm: 1_000,
    fuelNote: "full",
    balancePaise: trip.price.partnerPayablePaise,
    depositPaise: trip.price.depositPaise,
    otp,
  };
}

function photos(storage: MemoryObjectStorage, count: number, name = "photo"): string[] {
  const keys: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const key = `documents/partner-user/${name}-${index}.jpg`;
    void storage.write("private", key, Buffer.from("jpeg"), "image/jpeg");
    keys.push(key);
  }
  return keys;
}

async function confirmed(
  bookings: ReturnType<typeof createBookingService>,
  store: MemoryBookingStore,
  customer: Actor,
  partner: Actor,
) {
  const now = new Date("2026-11-30T04:30:00.000Z");
  const pickupAt = new Date("2026-12-04T04:30:00.000Z");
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
  return { ...created, now, returnAt, snapshot };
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
  const storage = new MemoryObjectStorage();
  const bookings = createBookingService(store);
  const handovers = createHandoverService({
    store,
    photos: createHandoverPhotos(storage),
    ttlMs: env.OTP_TTL_MS,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    encryptionKey: Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64"),
  });
  return { handovers, bookings, customer, partner, settings, storage, store };
}
