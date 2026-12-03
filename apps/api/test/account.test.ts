import request from "supertest";
import { describe, expect, it } from "vitest";
import { provisionAdmin } from "../src/auth/admin.js";
import { currentTotp, decryptSecret } from "../src/auth/crypto.js";
import { MemoryAuthStores } from "../src/auth/memory.js";
import { authPolicy, secretsFromEnv } from "../src/auth/secrets.js";
import { AuthService } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings, StoredBooking } from "../src/domain/booking-store.js";
import { createCatalogService } from "../src/domain/catalog.js";
import { MemoryCatalog } from "../src/domain/catalog-memory.js";
import { memoryInbox, memoryPushTokens } from "../src/routes/notifications.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { createUploadService } from "../src/storage/uploads.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { DRIVING_LICENCE_CONSENT, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import { testEnv } from "./env-fixture.js";

const env = loadEnv(testEnv);
const secrets = secretsFromEnv(env);

class RecordingSms {
  sent: string[] = [];
  async send(_phone: string, body: string): Promise<void> {
    this.sent.push(body);
  }
  code(): string {
    const match = /\b(\d{6})\b/.exec(this.sent.at(-1) ?? "");
    if (!match?.[1]) throw new Error("SMS did not include a code");
    return match[1];
  }
}

function priced(): PriceSettings {
  const settings = new Settings(initialSettings);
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
    idDocumentRetentionDays: settings.idDocumentRetentionDays,
    pickupReminderHours: settings.pickupReminderHours,
    readyReplyMinutes: settings.readyReplyMinutes,
    deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
    carsEnabled: settings.carsEnabled,
  };
}

function world() {
  const sms = new RecordingSms();
  const stores = new MemoryAuthStores();
  const now = new Date("2026-06-01T00:00:00.000Z");
  const auth = new AuthService(stores, sms, authPolicy(env), secrets, () => now);
  const memory = new MemoryCatalog();
  const catalog = createCatalogService(memory);
  const storage = new MemoryObjectStorage();
  const uploads = createUploadService(storage, {
    maxBytes: env.MAX_UPLOAD_BYTES,
    expiresIn: env.PRESIGN_TTL_SECONDS,
  });
  const bookings = new MemoryBookingStore(priced());
  const tokens = memoryPushTokens();
  const inbox = memoryInbox();
  const app = createApp(
    env,
    auth,
    catalog,
    uploads,
    async () => false,
    createBookingService(bookings),
    undefined,
    tokens,
    undefined,
    undefined,
    undefined,
    undefined,
    inbox,
  );
  return { app, sms, stores, auth, memory, storage, bookings, tokens, inbox, now };
}

async function login(stack: ReturnType<typeof world>, phone: string) {
  const sent = await request(stack.app).post("/auth/otp/request").send({ phone });
  expect(sent.status).toBe(200);
  const response = await request(stack.app)
    .post("/auth/otp/verify")
    .send({ phone, code: stack.sms.code(), client: "mobile" });
  expect(response.status).toBe(200);
  return response.body as {
    accessToken: string;
    user: { id: string; role: string };
  };
}

describe("account deletion", () => {
  it("requires the phrase and a signed-in customer", async () => {
    const stack = world();
    const missing = await request(stack.app)
      .post("/account/deletion")
      .send({ confirm: "delete my account" });
    expect(missing.status).toBe(401);
    const session = await login(stack, "+919100000201");
    const wrong = await request(stack.app)
      .post("/account/deletion")
      .set("Authorization", `Bearer ${session.accessToken}`)
      .send({ confirm: "please" });
    expect(wrong.status).toBe(400);
  });

  it("refuses an admin and an open booking", async () => {
    const stack = world();
    const phone = "+919100000202";
    await provisionAdmin(
      { phone, name: "Ada Admin" },
      stack.stores.users,
      stack.stores.factors,
      secrets.encryptionKey,
    );
    const code = await request(stack.app).post("/auth/otp/request").send({ phone });
    expect(code.status).toBe(200);
    const pending = await request(stack.app)
      .post("/auth/otp/verify")
      .send({ phone, code: stack.sms.code(), client: "mobile" });
    const admin = await stack.stores.users.findByPhone(phone);
    if (!admin) throw new Error("admin missing");
    const factor = await stack.stores.factors.findByUserId(admin.id);
    if (!factor) throw new Error("factor missing");
    const totp = currentTotp(decryptSecret(factor, secrets.encryptionKey), stack.now);
    const session = await request(stack.app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: totp,
      client: "mobile",
    });
    expect(session.status).toBe(200);
    const refused = await request(stack.app)
      .post("/account/deletion")
      .set("Authorization", `Bearer ${session.body.accessToken}`)
      .send({ confirm: "delete my account" });
    expect(refused.status).toBe(403);

    const customer = await login(stack, "+919100000203");
    stack.bookings.bookings.push({
      id: "bk-open",
      customerId: customer.user.id,
      partnerId: "partner-x",
      status: "CONFIRMED",
      pickupAt: new Date("2026-06-01T00:00:00.000Z"),
      statusHistory: [],
    } as unknown as StoredBooking);
    const blocked = await request(stack.app)
      .post("/account/deletion")
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .send({ confirm: "delete my account" });
    expect(blocked.status).toBe(409);
    expect((await stack.stores.users.findById(customer.user.id))?.status).toBe("active");
  });

  it("tombstones the user and keeps bookings, payments, and vehicle papers", async () => {
    const stack = world();
    const session = await login(stack, "+919100000204");
    const userId = session.user.id;
    const partner = await stack.memory.partners.insert({
      userId,
      shopName: "Rama",
      verificationStatus: "approved",
      reviewReason: "",
      warningCount: 0,
    });
    const vehicle = await stack.memory.vehicles.insert({
      partnerId: partner.id,
      pickupPointId: "point-1",
      type: "scooter",
      brand: "Honda",
      model: "Activa",
      registrationNumber: "AS01AB1234",
      photos: ["photos/a.jpg"],
      pricePerHourPaise: 100,
      pricePerDayPaise: 500,
      pricePerWeekPaise: 2_000,
      depositPaise: 1_000,
      includedKmPerDay: 80,
      extraKmRatePaise: 10,
      lateFeePerHourPaise: 20,
      fuelRule: "full_to_full",
      status: "approved",
      reviewReason: "",
      listed: true,
    });
    const licence = await stack.memory.documents.insert({
      ownerType: "user",
      ownerId: userId,
      type: "driving_licence",
      fileKey: `documents/${userId}/licence.jpg`,
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: ["scooter"],
      consentGivenAt: new Date(),
      consentPurpose: DRIVING_LICENCE_CONSENT,
      warningsSent: [],
    });
    const rental = await stack.memory.documents.insert({
      ownerType: "partner",
      ownerId: partner.id,
      type: "rental_licence",
      fileKey: `documents/${userId}/rental.pdf`,
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: new Date(),
      consentPurpose: RENTAL_LICENCE_CONSENT,
      warningsSent: [],
    });
    const paper = await stack.memory.documents.insert({
      ownerType: "vehicle",
      ownerId: vehicle.id,
      type: "rc",
      fileKey: `documents/${userId}/rc.pdf`,
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: null,
      consentPurpose: "",
      warningsSent: [],
    });
    await stack.storage.write(
      "private",
      licence.fileKey,
      Buffer.from([0xff, 0xd8, 0xff]),
      "image/jpeg",
    );
    await stack.storage.write(
      "private",
      rental.fileKey,
      Buffer.from("%PDF-"),
      "application/pdf",
    );
    await stack.storage.write(
      "private",
      paper.fileKey,
      Buffer.from("%PDF-"),
      "application/pdf",
    );
    stack.bookings.bookings.push({
      id: "bk-done",
      customerId: userId,
      partnerId: partner.id,
      status: "COMPLETED",
      pickupAt: new Date("2026-01-01T00:00:00.000Z"),
      statusHistory: [],
    } as unknown as StoredBooking);
    stack.bookings.payments.push({
      id: "pay-done",
      bookingId: "bk-done",
      amountPaise: 1_500,
      status: "captured",
    });
    await stack.tokens.save(userId, "ExponentPushToken[rider]");

    const deleted = await request(stack.app)
      .post("/account/deletion")
      .set("Authorization", `Bearer ${session.accessToken}`)
      .send({ confirm: "delete my account" });
    expect(deleted.status).toBe(204);

    const account = await stack.stores.users.findById(userId);
    expect(account?.name).toBe("Deleted");
    expect(account?.status).toBe("suspended");
    expect(account?.phone).toMatch(/^\+9\d{14}$/);
    expect(await stack.stores.users.findByPhone("+919100000204")).toBeNull();
    expect(await stack.stores.otp.latest("+919100000204")).toBeNull();
    expect(stack.tokens.read(userId)).toBeUndefined();
    expect(await stack.memory.documents.findById(licence.id)).toBeNull();
    expect(await stack.memory.documents.findById(rental.id)).toBeNull();
    expect(await stack.storage.head("private", licence.fileKey)).toBeNull();
    expect(await stack.storage.head("private", rental.fileKey)).toBeNull();
    expect(await stack.memory.documents.findById(paper.id)).not.toBeNull();
    expect(await stack.storage.head("private", paper.fileKey)).not.toBeNull();
    expect((await stack.memory.vehicles.findById(vehicle.id))?.listed).toBe(false);
    expect(stack.bookings.bookings.some((row) => row.id === "bk-done")).toBe(true);
    expect(stack.bookings.payments.some((row) => row.id === "pay-done")).toBe(true);
    await expect(stack.auth.authenticate(session.accessToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});

describe("notification inbox", () => {
  it("shows only the signed-in person's updates and marks those read", async () => {
    const stack = world();
    const session = await login(stack, "+919100000211");
    const mine = stack.inbox.add({
      userId: session.user.id,
      title: "Booking confirmed",
      body: "Partner accepted",
      href: "/bookings/abc",
    });
    const theirs = stack.inbox.add({
      userId: "f".repeat(24),
      title: "Secret",
      body: "Not yours",
    });
    const listed = await request(stack.app)
      .get("/notifications")
      .set("Authorization", `Bearer ${session.accessToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.notifications).toEqual([
      expect.objectContaining({
        id: mine,
        title: "Booking confirmed",
        body: "Partner accepted",
        href: "/bookings/abc",
        read: false,
      }),
    ]);
    const read = await request(stack.app)
      .post("/notifications/read")
      .set("Authorization", `Bearer ${session.accessToken}`)
      .send({ ids: [mine, theirs] });
    expect(read.status).toBe(200);
    const again = await request(stack.app)
      .get("/notifications")
      .set("Authorization", `Bearer ${session.accessToken}`);
    expect(again.body.notifications[0].read).toBe(true);
    const hidden = await stack.inbox.list("f".repeat(24));
    expect(hidden[0]?.read).toBe(false);
  });
});
