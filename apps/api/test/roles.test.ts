import { createHmac, randomBytes } from "node:crypto";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { encryptSecret, currentTotp } from "../src/auth/crypto.js";
import { MemoryAuthStores } from "../src/auth/memory.js";
import { authPolicy, secretsFromEnv } from "../src/auth/secrets.js";
import { AuthService } from "../src/auth/service.js";
import type { Actor } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import { createCatalogService } from "../src/domain/catalog.js";
import { MemoryCatalog } from "../src/domain/catalog-memory.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { memoryPaymentLedger } from "../src/domain/payment-ledger.js";
import { createPaymentService } from "../src/domain/payments.js";
import { webhookSignature, type RazorpayGateway } from "../src/domain/razorpay.js";
import { createTripService } from "../src/domain/trip.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { kokrajharOpeningHours } from "../src/seed/kokrajhar.js";
import { memoryPushTokens } from "../src/routes/notifications.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { createUploadService } from "../src/storage/uploads.js";
import { testEnv } from "./env-fixture.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000", OTP_IP_LIMIT: "1000" });
const hour = 60 * 60_000;
const customerId = "a".repeat(24);
const otherCustomerId = "b".repeat(24);
const partnerUserId = "c".repeat(24);
const strangerUserId = "d".repeat(24);
const adminId = "e".repeat(24);
const vehicleId = "f".repeat(24);
const customerPhone = "+919876500001";
const otherPhone = "+919876500002";
const partnerPhone = "+919876500003";
const strangerPhone = "+919876500004";
const adminPhone = "+919876500005";

class RecordingSms {
  sent: { phone: string; body: string }[] = [];

  async send(phone: string, body: string): Promise<void> {
    this.sent.push({ phone, body });
  }

  code(phone: string): string {
    const body = [...this.sent].reverse().find((row) => row.phone === phone)?.body ?? "";
    const match = /\b(\d{6})\b/.exec(body);
    if (!match?.[1]) throw new Error("SMS did not include a code");
    return match[1];
  }
}

const sms = new RecordingSms();
const authStores = new MemoryAuthStores();
const adminSecret = randomBytes(20);
const auth = new AuthService(authStores, sms, authPolicy(env), secretsFromEnv(env));
const settings = new Settings(initialSettings);
const priced = priceSettings(settings);
const store = new MemoryBookingStore(priced);
const catalogMemory = new MemoryCatalog();
const catalog = createCatalogService(catalogMemory);
const uploads = createUploadService(new MemoryObjectStorage(), {
  maxBytes: env.MAX_UPLOAD_BYTES,
  expiresIn: env.PRESIGN_TTL_SECONDS,
});
const bookings = createBookingService(store);
const gateway: RazorpayGateway = {
  async createOrder(input) {
    return {
      id: `order_${createHmac("sha256", "e2e").update(input.receipt).digest("hex").slice(0, 12)}`,
      amountPaise: input.amountPaise,
      currency: "INR",
    };
  },
  async refund(input) {
    return { id: "rfnd_role", amountPaise: input.amountPaise, status: "pending" };
  },
  async listPayments() {
    return [];
  },
  async listRefunds() {
    return [];
  },
};
const payments = createPaymentService({
  bookings,
  ledger: memoryPaymentLedger(store),
  gateway,
  keyId: env.RAZORPAY_KEY_ID,
  keySecret: env.RAZORPAY_KEY_SECRET,
  webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  onExtraFeePaid: async () => undefined,
});
const trips = createTripService({
  store,
  photos: { async assertPrivateImages() {} },
  alerts: { async shareSos() {} },
  charge: (actor, bookingId, amountPaise) =>
    payments.payExtra(actor, bookingId, amountPaise),
});
const app = createApp(
  env,
  auth,
  catalog,
  uploads,
  async () => priced.carsEnabled,
  bookings,
  payments,
  memoryPushTokens(),
  undefined,
  trips,
);

const tokens: Record<string, string> = {};

beforeAll(async () => {
  authStores.users.add({
    id: customerId,
    phone: customerPhone,
    name: "Mina",
    role: "customer",
    status: "active",
  });
  authStores.users.add({
    id: otherCustomerId,
    phone: otherPhone,
    name: "Ravi",
    role: "customer",
    status: "active",
  });
  authStores.users.add({
    id: partnerUserId,
    phone: partnerPhone,
    name: "Rama",
    role: "partner",
    status: "active",
  });
  authStores.users.add({
    id: strangerUserId,
    phone: strangerPhone,
    name: "Other shop",
    role: "partner",
    status: "active",
  });
  authStores.users.add({
    id: adminId,
    phone: adminPhone,
    name: "Ada",
    role: "admin",
    status: "active",
  });
  await authStores.factors.insert({
    userId: adminId,
    ...encryptSecret(adminSecret, Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64")),
  });
  catalogMemory.addUser({
    id: partnerUserId,
    role: "customer",
    verificationStatus: "approved",
    reviewReason: "",
  });
  const shop = await catalog.registerPartner(
    { userId: partnerUserId, role: "customer", phone: partnerPhone },
    "Riverside Scooters",
  );
  const admin: Actor = { userId: adminId, role: "admin", phone: adminPhone };
  await catalog.review(
    admin,
    { kind: "partner", id: shop.id },
    "approve",
    "Ready",
    new Date(),
  );
  const expiresAt = new Date("2028-01-01T00:00:00.000Z");
  store.partners.push({
    id: shop.id,
    userId: partnerUserId,
    verificationStatus: "approved",
  });
  store.vehicles.push({
    id: vehicleId,
    partnerId: shop.id,
    pickupPointId: "1".repeat(24),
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
    id: "1".repeat(24),
    partnerId: shop.id,
    latitude: 26.4,
    longitude: 90.27,
    openingHours: kokrajharOpeningHours(),
  });
  store.papers.push(
    ...VEHICLE_PAPERS.map((type) => ({
      ownerId: vehicleId,
      scope: "vehicle" as const,
      type,
      reviewStatus: "approved",
      expiresAt,
    })),
    {
      ownerId: shop.id,
      scope: "partner" as const,
      type: "rental_licence",
      reviewStatus: "approved",
      expiresAt,
    },
  );
  store.licences.push({
    userId: customerId,
    vehicleTypes: ["scooter"],
    reviewStatus: "approved",
    expiresAt,
  });
  tokens.customer = await login(customerPhone);
  tokens.other = await login(otherPhone);
  tokens.partner = await login(partnerPhone);
  tokens.stranger = await login(strangerPhone);
  tokens.admin = await login(adminPhone, currentTotp(adminSecret, new Date()));
});

describe("role access", () => {
  it("lets each role open its own desk and refuses the others", async () => {
    const customerDesk = await request(app)
      .get("/partner/desk")
      .set(authHeader(tokens.customer));
    const adminDeskAsPartner = await request(app)
      .get("/partner/desk")
      .set(authHeader(tokens.admin));
    const partnerDesk = await request(app)
      .get("/partner/desk")
      .set(authHeader(tokens.partner));
    const partnerAdmin = await request(app)
      .get("/admin/desk")
      .set(authHeader(tokens.partner));
    const customerAdmin = await request(app)
      .get("/admin/desk")
      .set(authHeader(tokens.customer));
    const adminDesk = await request(app).get("/admin/desk").set(authHeader(tokens.admin));

    expect(customerDesk.status).toBe(403);
    expect(adminDeskAsPartner.status).toBe(403);
    expect(partnerDesk.status).toBe(200);
    expect(partnerDesk.body.shopName).toBe("Riverside Scooters");
    expect(partnerDesk.body.handoverPhotoMin).toBe(priced.handoverPhotoMin);
    expect(partnerAdmin.status).toBe(403);
    expect(customerAdmin.status).toBe(403);
    expect(adminDesk.status).toBe(200);
    expect(adminDesk.body.settings.handoverPhotoMin).toBe(priced.handoverPhotoMin);
  });

  it("lets a customer book and keeps partners and admins out of that action", async () => {
    const quote = await request(app)
      .post("/bookings/quote")
      .set(authHeader(tokens.customer))
      .send(trip());
    const partnerQuote = await request(app)
      .post("/bookings/quote")
      .set(authHeader(tokens.partner))
      .send(trip());
    const adminQuote = await request(app)
      .post("/bookings/quote")
      .set(authHeader(tokens.admin))
      .send(trip());
    const created = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.customer))
      .send(trip());
    const partnerCreate = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.partner))
      .send(trip(2));
    const adminCreate = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.admin))
      .send(trip(3));

    expect(quote.status).toBe(200);
    expect(quote.body.price.bookingFeePaise).toBe(
      created.body.price?.bookingFeePaise ?? quote.body.price.bookingFeePaise,
    );
    expect(partnerQuote.status).toBe(403);
    expect(adminQuote.status).toBe(403);
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("PAYMENT_PENDING");
    expect(partnerCreate.status).toBe(403);
    expect(adminCreate.status).toBe(403);

    const hidden = await request(app)
      .get(`/bookings/${created.body.id}`)
      .set(authHeader(tokens.other));
    const inspected = await request(app)
      .get(`/bookings/${created.body.id}`)
      .set(authHeader(tokens.admin));
    const own = await request(app)
      .get(`/bookings/${created.body.id}`)
      .set(authHeader(tokens.customer));
    expect(hidden.status).toBe(403);
    expect(inspected.status).toBe(200);
    expect(own.status).toBe(200);
    expect(own.body.id).toBe(created.body.id);
  });

  it("lets the owning partner accept or reject and refuses admin ownership", async () => {
    const created = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.customer))
      .send(trip(4));
    expect(created.status).toBe(201);
    const paid = await capture(created.body.id, created.body.razorpay);
    expect(paid.status).toBe(200);

    const customerAccept = await request(app)
      .post(`/bookings/${created.body.id}/accept`)
      .set(authHeader(tokens.customer))
      .send({});
    const adminAccept = await request(app)
      .post(`/bookings/${created.body.id}/accept`)
      .set(authHeader(tokens.admin))
      .send({});
    const strangerAccept = await request(app)
      .post(`/bookings/${created.body.id}/accept`)
      .set(authHeader(tokens.stranger))
      .send({});
    const accepted = await request(app)
      .post(`/bookings/${created.body.id}/accept`)
      .set(authHeader(tokens.partner))
      .send({});

    expect(customerAccept.status).toBe(403);
    expect(adminAccept.status).toBe(403);
    expect(strangerAccept.status).toBe(403);
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe("CONFIRMED");

    const rejectedBooking = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.customer))
      .send(trip(6));
    expect(rejectedBooking.status).toBe(201);
    await capture(rejectedBooking.body.id, rejectedBooking.body.razorpay);
    const customerReject = await request(app)
      .post(`/bookings/${rejectedBooking.body.id}/reject`)
      .set(authHeader(tokens.customer))
      .send({ reason: "No" });
    const adminReject = await request(app)
      .post(`/bookings/${rejectedBooking.body.id}/reject`)
      .set(authHeader(tokens.admin))
      .send({ reason: "No" });
    const rejected = await request(app)
      .post(`/bookings/${rejectedBooking.body.id}/reject`)
      .set(authHeader(tokens.partner))
      .send({ reason: "No helmet in stock" });
    expect(customerReject.status).toBe(403);
    expect(adminReject.status).toBe(403);
    expect(rejected.status).toBe(200);
    expect(rejected.body.status).toBe("REJECTED");
  });

  it("lets the customer cancel and the admin change settings, not each other's work", async () => {
    const created = await request(app)
      .post("/bookings")
      .set(authHeader(tokens.customer))
      .send(trip(8));
    expect(created.status).toBe(201);
    await capture(created.body.id, created.body.razorpay);
    const adminCancel = await request(app)
      .post(`/bookings/${created.body.id}/cancel`)
      .set(authHeader(tokens.admin));
    const partnerCancel = await request(app)
      .post(`/bookings/${created.body.id}/cancel`)
      .set(authHeader(tokens.stranger));
    const cancelled = await request(app)
      .post(`/bookings/${created.body.id}/cancel`)
      .set(authHeader(tokens.customer));
    expect(adminCancel.status).toBe(403);
    expect(partnerCancel.status).toBe(403);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe("CANCELLED");
    expect(cancelled.body.refundPaise).toBe(created.body.price.bookingFeePaise);

    const customerSettings = await request(app)
      .patch("/admin/settings")
      .set(authHeader(tokens.customer))
      .send(settingsBody());
    const saved = await request(app)
      .patch("/admin/settings")
      .set(authHeader(tokens.admin))
      .send(settingsBody());
    const fee = created.body.price.bookingFeePaise;
    const partnerCoupon = await request(app)
      .post("/admin/coupons")
      .set(authHeader(tokens.partner))
      .send(coupon(fee));
    const issued = await request(app)
      .post("/admin/coupons")
      .set(authHeader(tokens.admin))
      .send(coupon(fee));
    expect(customerSettings.status).toBe(403);
    expect(saved.status).toBe(204);
    expect(partnerCoupon.status).toBe(403);
    expect(issued.status).toBe(201);
    expect(issued.body.amountPaise).toBe(fee);
  });
});

function trip(day = 1) {
  const pickupAt = new Date("2026-12-01T04:30:00.000Z");
  pickupAt.setUTCDate(pickupAt.getUTCDate() + day);
  return {
    vehicleId,
    pickupAt: pickupAt.toISOString(),
    returnAt: new Date(pickupAt.getTime() + 2 * hour).toISOString(),
  };
}

function settingsBody() {
  return {
    bookingFeeBps: priced.bookingFeeBps,
    paymentHoldMinutes: priced.paymentHoldMinutes,
    partnerAcceptMinutes: priced.partnerAcceptMinutes,
    bookingGapMinutes: priced.bookingGapMinutes,
    fullRefundCancelHours: priced.fullRefundCancelHours,
    lateCancelKeepFeeBps: priced.lateCancelKeepFeeBps,
    noShowAfterHours: priced.noShowAfterHours,
    freeDateChangeMinHours: priced.freeDateChangeMinHours,
    freeDateChangeCount: priced.freeDateChangeCount,
    breakdownCallMinutes: priced.breakdownCallMinutes,
    breakdownFixHours: priced.breakdownFixHours,
    deliveryFeePerKmPaise: priced.deliveryFeePerKmPaise,
    pickupReminderHours: priced.pickupReminderHours,
    readyReplyMinutes: priced.readyReplyMinutes,
    handoverPhotoMin: priced.handoverPhotoMin,
    idDocumentRetentionDays: priced.idDocumentRetentionDays,
    carsEnabled: priced.carsEnabled,
    documentWarnDays: priced.documentWarnDays,
  };
}

function coupon(amountPaise: number) {
  return {
    customerId,
    amountPaise,
    reason: "Partner cancelled",
    expiresAt: "2027-01-01T00:00:00.000Z",
  };
}

async function capture(
  bookingId: string,
  razorpay: { orderId: string; amountPaise: number },
) {
  const body = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: `pay_${bookingId.slice(0, 8)}`,
          order_id: razorpay.orderId,
          amount: razorpay.amountPaise,
          status: "captured",
          currency: "INR",
        },
      },
    },
  });
  return request(app)
    .post("/webhooks/razorpay")
    .set("Content-Type", "application/json")
    .set(
      "x-razorpay-signature",
      webhookSignature(Buffer.from(body), env.RAZORPAY_WEBHOOK_SECRET),
    )
    .set("x-razorpay-event-id", `evt_${bookingId}`)
    .send(body);
}

async function login(phone: string, totp?: string): Promise<string> {
  const sent = await request(app).post("/auth/otp/request").send({ phone });
  expect(sent.status).toBe(200);
  const response = await request(app)
    .post("/auth/otp/verify")
    .send({ phone, code: sms.code(phone), client: "mobile", totp });
  expect(response.status).toBe(200);
  if (typeof response.body.accessToken !== "string") {
    throw new Error("Login did not return an access token");
  }
  return response.body.accessToken;
}

function authHeader(token: string | undefined) {
  return { Authorization: `Bearer ${token ?? ""}` };
}

function priceSettings(row: Settings): PriceSettings {
  return {
    bookingFeeBps: row.bookingFeeBps,
    paymentHoldMinutes: row.paymentHoldMinutes,
    partnerAcceptMinutes: row.partnerAcceptMinutes,
    bookingGapMinutes: row.bookingGapMinutes,
    fullRefundCancelHours: row.fullRefundCancelHours,
    lateCancelKeepFeeBps: row.lateCancelKeepFeeBps,
    freeDateChangeMinHours: row.freeDateChangeMinHours,
    freeDateChangeCount: row.freeDateChangeCount,
    breakdownCallMinutes: row.breakdownCallMinutes,
    breakdownFixHours: row.breakdownFixHours,
    noShowAfterHours: row.noShowAfterHours,
    handoverPhotoMin: row.handoverPhotoMin,
    documentWarnDays: [...row.documentWarnDays],
    idDocumentRetentionDays: row.idDocumentRetentionDays,
    pickupReminderHours: row.pickupReminderHours,
    readyReplyMinutes: row.readyReplyMinutes,
    deliveryFeePerKmPaise: row.deliveryFeePerKmPaise,
    carsEnabled: row.carsEnabled,
  };
}
