import { createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/auth/service.js";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import { memoryPaymentLedger } from "../src/domain/payment-ledger.js";
import {
  decideCapture,
  kolkataDayBounds,
  reconcilePayments,
  refundPaise,
} from "../src/domain/payment-rules.js";
import { createPaymentService } from "../src/domain/payments.js";
import {
  createRazorpayGateway,
  paymentSignature,
  paymentSignatureMatches,
  webhookSignature,
  webhookSignatureMatches,
  type RazorpayGateway,
} from "../src/domain/razorpay.js";
import { HttpError } from "../src/http/errors.js";
import { loadEnv } from "../src/config/env.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { kokrajharOpeningHours } from "../src/seed/kokrajhar.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const hour = 60 * 60_000;

describe("Razorpay signatures", () => {
  it("matches the HMAC of the order, payment, and raw webhook body", () => {
    const secret = env.RAZORPAY_KEY_SECRET;
    const expected = createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
    expect(paymentSignature("order_1", "pay_1", secret)).toBe(expected);
    expect(paymentSignatureMatches("order_1", "pay_1", expected, secret)).toBe(true);
    expect(paymentSignatureMatches("order_1", "pay_1", "short", secret)).toBe(false);

    const raw = Buffer.from('{"event":"payment.captured"}');
    const signed = createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
      .update(raw)
      .digest("hex");
    expect(webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET)).toBe(signed);
    expect(webhookSignatureMatches(raw, signed, env.RAZORPAY_WEBHOOK_SECRET)).toBe(true);
    const changed = Buffer.from('{"event":"payment.captured"} ');
    expect(webhookSignatureMatches(changed, signed, env.RAZORPAY_WEBHOOK_SECRET)).toBe(
      false,
    );
  });
});

describe("payment decisions", () => {
  const settings = new Settings(initialSettings);

  it("confirms an open hold and refunds a late capture once", () => {
    const now = new Date("2026-12-01T04:30:00.000Z");
    const open = new Date(now.getTime() + settings.paymentHoldMinutes * 60_000);
    expect(
      decideCapture({
        bookingStatus: "PAYMENT_PENDING",
        holdExpiresAt: open,
        now,
        localAmountPaise: 7_500,
        remoteAmountPaise: 7_500,
        refundedPaise: 0,
      }),
    ).toBe("confirm");
    expect(
      decideCapture({
        bookingStatus: "PAYMENT_PENDING",
        holdExpiresAt: now,
        now,
        localAmountPaise: 7_500,
        remoteAmountPaise: 7_500,
        refundedPaise: 0,
      }),
    ).toBe("refund_late");
    expect(
      decideCapture({
        bookingStatus: "REQUESTED",
        holdExpiresAt: open,
        now,
        localAmountPaise: 7_500,
        remoteAmountPaise: 7_500,
        refundedPaise: 0,
      }),
    ).toBe("already_done");
    expect(
      decideCapture({
        bookingStatus: "EXPIRED",
        holdExpiresAt: now,
        now,
        localAmountPaise: 7_500,
        remoteAmountPaise: 7_500,
        refundedPaise: 7_500,
      }),
    ).toBe("already_done");
    expect(
      decideCapture({
        bookingStatus: "PAYMENT_PENDING",
        holdExpiresAt: open,
        now,
        localAmountPaise: 7_500,
        remoteAmountPaise: 7_501,
        refundedPaise: 0,
      }),
    ).toBe("reject_amount");
  });

  it("refunds the remainder, then refuses one extra paise", () => {
    const captured = 7_500;
    const partial = refundPaise({
      capturedPaise: captured,
      refundedPaise: 0,
      requestedPaise: 2_000,
    });
    expect(partial).toBe(2_000);
    expect(refundPaise({ capturedPaise: captured, refundedPaise: partial })).toBe(
      captured - partial,
    );
    expect(() =>
      refundPaise({
        capturedPaise: captured,
        refundedPaise: captured,
        requestedPaise: 1,
      }),
    ).toThrow(HttpError);
  });

  it("lists payments that exist on only one side", () => {
    const report = reconcilePayments({
      localPayments: [
        { razorpayPaymentId: "pay_local", amountPaise: 100 },
        { razorpayPaymentId: "pay_both", amountPaise: 200 },
      ],
      remotePayments: [
        { id: "pay_both", amountPaise: 201, status: "captured" },
        { id: "pay_remote", amountPaise: 300, status: "captured" },
        { id: "pay_auth", amountPaise: 400, status: "authorized" },
      ],
      localRefunds: [{ razorpayRefundId: "rfnd_local", amountPaise: 50 }],
      remoteRefunds: [],
    });
    expect(report.missingLocally).toEqual(["pay_remote"]);
    expect(report.missingAtRazorpay).toEqual(["pay_local"]);
    expect(report.amountMismatches).toEqual(["pay_both"]);
    expect(report.refundsMissingAtRazorpay).toEqual(["rfnd_local"]);
  });

  it("bounds a Kolkata calendar day", () => {
    const bounds = kolkataDayBounds("2026-11-27");
    expect(bounds.from.toISOString()).toBe("2026-11-26T18:30:00.000Z");
    expect(bounds.to.getTime() - bounds.from.getTime()).toBe(24 * hour);
  });
});

describe("booking fee checkout", () => {
  it("creates one Razorpay order for the booking fee and ignores a second call", async () => {
    const { payments, customer, bookings, calls } = ready();
    const booking = await bookings.create(
      customer,
      trip(),
      new Date("2026-12-01T04:00:00.000Z"),
    );
    const order = await payments.createOrder(customer, booking.id);
    const again = await payments.createOrder(customer, booking.id);
    expect(calls.orders).toHaveLength(1);
    expect(calls.orders[0]?.amountPaise).toBe(booking.price.bookingFeePaise);
    expect(calls.orders[0]?.amountPaise).not.toBe(
      booking.price.rentPaise + booking.price.depositPaise,
    );
    expect(order).toEqual(again);
    expect(order.currency).toBe("INR");
    expect(order.keyId).toBe(env.RAZORPAY_KEY_ID);
  });

  it("posts that fee to Razorpay with the server key", async () => {
    const { bookings, ledger, customer } = ready();
    const booking = await bookings.create(
      customer,
      trip(),
      new Date("2026-12-01T04:00:00.000Z"),
    );
    let seen: { url?: string; auth?: string; amount?: number } = {};
    const gateway = createRazorpayGateway(
      env.RAZORPAY_KEY_ID,
      env.RAZORPAY_KEY_SECRET,
      async (url, init) => {
        const body = JSON.parse(String(init?.body)) as { amount: number };
        seen = {
          url: String(url),
          auth: new Headers(init?.headers).get("authorization") ?? "",
          amount: body.amount,
        };
        return Response.json({ id: "order_http", amount: body.amount, currency: "INR" });
      },
    );
    const payments = createPaymentService({
      bookings,
      ledger,
      gateway,
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    });
    await payments.createOrder(customer, booking.id);
    expect(seen.url).toBe("https://api.razorpay.com/v1/orders");
    expect(seen.amount).toBe(booking.price.bookingFeePaise);
    expect(seen.auth).toBe(
      `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
    );
  });

  it("refunds with an idempotency header and hides Razorpay errors", async () => {
    let header = "";
    let body: { amount?: number; speed?: string } = {};
    const gateway = createRazorpayGateway(
      env.RAZORPAY_KEY_ID,
      env.RAZORPAY_KEY_SECRET,
      async (_url, init) => {
        header = new Headers(init?.headers).get("x-refund-idempotency") ?? "";
        body = JSON.parse(String(init?.body)) as { amount: number; speed: string };
        return Response.json({ id: "rfnd_http", amount: body.amount, status: "pending" });
      },
    );
    await gateway.refund({
      paymentId: "pay_1",
      amountPaise: 3_000,
      receipt: "refund_1",
      idempotencyKey: "dk-refund_1",
    });
    expect(header).toBe("dk-refund_1");
    expect(body).toEqual({ amount: 3_000, speed: "normal", receipt: "refund_1" });

    const failing = createRazorpayGateway(
      env.RAZORPAY_KEY_ID,
      env.RAZORPAY_KEY_SECRET,
      async () => new Response("secret-key", { status: 401 }),
    );
    await expect(
      failing.createOrder({ amountPaise: 100, receipt: "receipt", notes: {} }),
    ).rejects.toMatchObject({ statusCode: 502, message: "Razorpay request failed" });
  });

  it("does not call Razorpay when the fee is zero", async () => {
    const { payments, customer, bookings, calls } = ready(0);
    const booking = await bookings.create(
      customer,
      trip(),
      new Date("2026-12-01T04:00:00.000Z"),
    );
    await expect(payments.createOrder(customer, booking.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(calls.orders).toHaveLength(0);
  });

  it("checks the checkout signature without moving the booking", async () => {
    const { payments, customer, booking } = await checkout();
    const order = await payments.createOrder(customer, booking.id);
    const signature = paymentSignature(order.orderId, "pay_1", env.RAZORPAY_KEY_SECRET);
    const checked = await payments.verifyCheckout(customer, booking.id, {
      orderId: order.orderId,
      paymentId: "pay_1",
      signature,
    });
    expect(checked).toEqual({ signatureValid: true, status: "PAYMENT_PENDING" });
    await expect(
      payments.verifyCheckout(customer, booking.id, {
        orderId: order.orderId,
        paymentId: "pay_1",
        signature: "not-the-signature",
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("webhook", () => {
  it("rejects an extra-fee capture when the amount does not match", async () => {
    const built = ready();
    const booking = await built.bookings.create(
      built.customer,
      trip(),
      new Date("2026-12-01T04:00:00.000Z"),
    );
    const row = built.store.bookings.find((item) => item.id === booking.id);
    if (!row) throw new Error("missing booking");
    row.status = "ON_TRIP";
    let applied = 0;
    const payments = createPaymentService({
      bookings: built.bookings,
      ledger: memoryPaymentLedger(built.store),
      gateway: {
        async createOrder(input) {
          return { id: "order_extra", amountPaise: input.amountPaise, currency: "INR" };
        },
        async refund() {
          throw new Error("refund");
        },
        async listPayments() {
          return [];
        },
        async listRefunds() {
          return [];
        },
      },
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
      onExtraFeePaid: async () => {
        applied += 1;
      },
    });
    const order = await payments.payExtra(built.customer, booking.id, 5_000);
    const raw = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_extra",
              order_id: order.orderId,
              amount: order.amountPaise + 1,
              status: "captured",
              currency: "INR",
            },
          },
        },
      }),
    );
    await expect(
      payments.handleWebhook(
        raw,
        webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
        "evt_extra",
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(applied).toBe(0);
    expect(
      built.store.payments.find((item) => item.razorpayOrderId === order.orderId)?.status,
    ).not.toBe("captured");
  });

  it("moves to REQUESTED once, even when the same event arrives twice", async () => {
    const { payments, store, booking } = await checkout();
    const now = new Date("2026-12-01T04:00:00.000Z");
    const raw = captured(booking.id, store, booking.price.bookingFeePaise);
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_1",
      now,
    );
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_1",
      now,
    );
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "",
      now,
    );
    const saved = store.bookings.find((row) => row.id === booking.id);
    expect(saved?.status).toBe("REQUESTED");
    expect(saved?.statusHistory.filter((row) => row.to === "REQUESTED")).toHaveLength(1);
    expect(store.payments[0]?.status).toBe("captured");
  });

  it("leaves the booking on hold when payment fails", async () => {
    const { payments, store, booking } = await checkout();
    const raw = Buffer.from(
      JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_fail",
              order_id: store.payments[0]?.razorpayOrderId,
              amount: booking.price.bookingFeePaise,
              status: "failed",
              currency: "INR",
            },
          },
        },
      }),
    );
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_fail",
    );
    expect(store.bookings[0]?.status).toBe("PAYMENT_PENDING");
    expect(store.payments[0]?.status).toBe("failed");
  });

  it("refunds a capture that arrives after the hold, and retries the same refund", async () => {
    const { payments, store, booking, calls } = await checkout();
    calls.failRefunds = 1;
    const late = new Date(booking.holdExpiresAt!.getTime() + 1_000);
    const raw = captured(booking.id, store, booking.price.bookingFeePaise);
    await expect(
      payments.handleWebhook(
        raw,
        webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
        "evt_late",
        late,
      ),
    ).rejects.toMatchObject({ statusCode: 502 });
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_late",
      late,
    );
    expect(store.bookings[0]?.status).toBe("EXPIRED");
    expect(store.refunds).toHaveLength(1);
    expect(store.refunds[0]?.amountPaise).toBe(booking.price.bookingFeePaise);
    expect(store.refunds[0]?.reason).toBe("Payment arrived after the hold expired");
    expect(calls.refunds).toHaveLength(2);
    expect(calls.refunds[0]?.idempotencyKey).toBe(calls.refunds[1]?.idempotencyKey);
    expect(store.refunds[0]?.razorpayRefundId).toBe("rfnd_1");
  });

  it("rejects a webhook whose amount or signature does not match", async () => {
    const { payments, store, booking } = await checkout();
    const raw = captured(booking.id, store, booking.price.bookingFeePaise + 1);
    await expect(
      payments.handleWebhook(
        raw,
        webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
        "evt_bad",
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      payments.handleWebhook(raw, "bad-signature", "evt_bad"),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(store.bookings[0]?.status).toBe("PAYMENT_PENDING");
  });

  it("sends a partner rejection refund once", async () => {
    const { payments, bookings, store, booking, calls } = await checkout();
    const now = new Date("2026-12-01T04:00:00.000Z");
    const raw = captured(booking.id, store, booking.price.bookingFeePaise);
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_reject",
      now,
    );
    const partner: Actor = {
      userId: "partner-user",
      role: "partner",
      phone: "+910000000099",
    };
    await bookings.reject(partner, booking.id, "No helmet in stock", now);
    await payments.submitPendingRefunds(booking.id);
    await payments.submitPendingRefunds(booking.id);
    expect(store.bookings[0]?.status).toBe("REJECTED");
    expect(store.refunds).toHaveLength(1);
    expect(calls.refunds).toHaveLength(1);
    expect(calls.refunds[0]?.amountPaise).toBe(booking.price.bookingFeePaise);
  });

  it("refunds part of the fee, then the rest, and stops", async () => {
    const { payments, store, booking, calls } = await checkout();
    const now = new Date("2026-12-01T04:00:00.000Z");
    const raw = captured(booking.id, store, booking.price.bookingFeePaise);
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_ok",
      now,
    );
    const admin: Actor = { userId: "admin-1", role: "admin", phone: "+910000000003" };
    const part = Math.floor(booking.price.bookingFeePaise / 2);
    await payments.refund(admin, booking.id, part, "Goodwill");
    await payments.refund(admin, booking.id, undefined, "The rest");
    await expect(payments.refund(admin, booking.id, 1, "Too much")).rejects.toMatchObject(
      {
        statusCode: 409,
      },
    );
    const sent = calls.refunds.reduce((sum, row) => sum + row.amountPaise, 0);
    expect(sent).toBe(booking.price.bookingFeePaise);
    expect(store.refunds).toHaveLength(2);
  });

  it("reports a captured payment that Razorpay does not list", async () => {
    const { payments, store, booking } = await checkout();
    const now = new Date("2026-11-27T05:00:00.000Z");
    const raw = captured(booking.id, store, booking.price.bookingFeePaise);
    await payments.handleWebhook(
      raw,
      webhookSignature(raw, env.RAZORPAY_WEBHOOK_SECRET),
      "evt_day",
      now,
    );
    const report = await payments.reconcile("2026-11-27");
    expect(report.missingAtRazorpay).toEqual([store.payments[0]?.razorpayPaymentId]);
  });
});

describe("payment HTTP", () => {
  const stack = testCatalog(env);
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  it("rejects a webhook with a bad signature and accepts the same event twice", async () => {
    const body = JSON.stringify({ event: "payment.authorized", payload: {} });
    const bad = await request(app)
      .post("/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "deadbeef")
      .send(body);
    expect(bad.status).toBe(400);

    const signature = webhookSignature(Buffer.from(body), env.RAZORPAY_WEBHOOK_SECRET);
    const first = await request(app)
      .post("/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signature)
      .set("x-razorpay-event-id", "evt_http")
      .send(body);
    const second = await request(app)
      .post("/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signature)
      .set("x-razorpay-event-id", "evt_http")
      .send(body);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ duplicate: false });
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ duplicate: true });
  });
});

function captured(
  bookingId: string,
  store: MemoryBookingStore,
  amountPaise: number,
): Buffer {
  const orderId = store.payments.find(
    (row) => row.bookingId === bookingId,
  )?.razorpayOrderId;
  return Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_captured",
            order_id: orderId,
            amount: amountPaise,
            status: "captured",
            currency: "INR",
          },
        },
      },
    }),
  );
}

async function checkout() {
  const built = ready();
  const booking = await built.bookings.create(
    built.customer,
    trip(),
    new Date("2026-12-01T04:00:00.000Z"),
  );
  await built.payments.createOrder(built.customer, booking.id);
  return { ...built, booking };
}

function trip() {
  const pickupAt = new Date("2026-12-04T04:30:00.000Z");
  return {
    vehicleId: "vehicle-1",
    pickupAt,
    returnAt: new Date(pickupAt.getTime() + 2 * hour),
  };
}

function ready(feeBps?: number) {
  const settings = new Settings(initialSettings);
  if (feeBps !== undefined) settings.bookingFeeBps = feeBps;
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
    openingHours: kokrajharOpeningHours(),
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
  const calls: {
    orders: { amountPaise: number }[];
    refunds: { amountPaise: number; idempotencyKey: string }[];
    failRefunds: number;
  } = { orders: [], refunds: [], failRefunds: 0 };
  const gateway: RazorpayGateway = {
    async createOrder(input) {
      calls.orders.push({ amountPaise: input.amountPaise });
      return {
        id: `order_${calls.orders.length}`,
        amountPaise: input.amountPaise,
        currency: "INR",
      };
    },
    async refund(input) {
      calls.refunds.push({
        amountPaise: input.amountPaise,
        idempotencyKey: input.idempotencyKey,
      });
      if (calls.failRefunds > 0) {
        calls.failRefunds -= 1;
        throw new HttpError(502, "Razorpay request failed");
      }
      return { id: "rfnd_1", amountPaise: input.amountPaise, status: "pending" };
    },
    async listPayments() {
      return [];
    },
    async listRefunds() {
      return [];
    },
  };
  const bookings = createBookingService(store);
  const payments = createPaymentService({
    bookings,
    ledger: memoryPaymentLedger(store),
    gateway,
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  });
  return {
    store,
    bookings,
    payments,
    customer,
    calls,
    ledger: memoryPaymentLedger(store),
  };
}

describe("Razorpay switched off", () => {
  it("refuses payment calls and keeps signature secrets unguessable", async () => {
    const { razorpayFromEnv } = await import("../src/domain/razorpay.js");
    const off = razorpayFromEnv(
      loadEnv({
        ...testEnv,
        RAZORPAY_KEY_ID: "",
        RAZORPAY_KEY_SECRET: "",
        RAZORPAY_WEBHOOK_SECRET: "",
      }),
    );
    await expect(
      off.gateway.createOrder({ amountPaise: 100, receipt: "r", notes: {} }),
    ).rejects.toMatchObject({ statusCode: 503 });
    expect(off.keyId).toBe("");
    expect(off.webhookSecret.length).toBeGreaterThanOrEqual(32);
    const raw = Buffer.from("{}");
    expect(
      webhookSignatureMatches(raw, webhookSignature(raw, ""), off.webhookSecret),
    ).toBe(false);
  });
});
