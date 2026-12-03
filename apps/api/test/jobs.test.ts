import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/auth/service.js";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { acceptDeadline, createBookingService } from "../src/domain/booking.js";
import { MemoryBookingStore } from "../src/domain/booking-memory.js";
import type { PriceSettings } from "../src/domain/booking-store.js";
import { transitionBooking } from "../src/domain/booking-status.js";
import { VEHICLE_PAPERS } from "../src/domain/expiry.js";
import {
  STALE_LOCK_MS,
  createJobRunner,
  memoryJobQueue,
  memoryJobSource,
  planBookingJobs,
  type JobContact,
} from "../src/domain/jobs.js";
import { memoryPaymentLedger } from "../src/domain/payment-ledger.js";
import { createPaymentService } from "../src/domain/payments.js";
import {
  createExpoPush,
  createNotifier,
  kolkataLabel,
  memoryNoticeLog,
  type PushSender,
} from "../src/domain/notifier.js";
import { HttpError } from "../src/http/errors.js";
import { loadEnv } from "../src/config/env.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { guwahatiOpeningHours } from "../src/seed/guwahati.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({ ...testEnv, RATE_LIMIT_MAX: "1000" });
const hour = 60 * 60_000;

describe("job plan", () => {
  const settings = new Settings(initialSettings);
  const rules = {
    pickupReminderHours: settings.pickupReminderHours,
    readyReplyMinutes: settings.readyReplyMinutes,
    noShowAfterHours: settings.noShowAfterHours,
  };

  it("times each job from the stored settings and the accept deadline", () => {
    const sunday = new Date("2026-11-29T04:00:00.000Z");
    const pickupAt = new Date("2026-12-02T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + 2 * hour);
    const acceptBy = acceptDeadline(
      sunday,
      settings.partnerAcceptMinutes,
      guwahatiOpeningHours(),
    );
    const requested = planBookingJobs(
      {
        id: "bk",
        status: "REQUESTED",
        pickupAt,
        returnAt,
        acceptBy,
        holdExpiresAt: new Date(sunday.getTime() + settings.paymentHoldMinutes * 60_000),
      },
      rules,
    );
    expect(requested.map((job) => job.name)).toEqual(["expire_request"]);
    expect(requested[0]?.runAt).toEqual(acceptBy);

    const confirmed = planBookingJobs(
      { id: "bk", status: "CONFIRMED", pickupAt, returnAt },
      rules,
    );
    const reminder = new Date(pickupAt.getTime() - rules.pickupReminderHours * hour);
    expect(confirmed.map((job) => [job.name, job.runAt.toISOString()])).toEqual([
      ["pickup_reminder", reminder.toISOString()],
      [
        "ready_check",
        new Date(reminder.getTime() + rules.readyReplyMinutes * 60_000).toISOString(),
      ],
      [
        "no_show",
        new Date(pickupAt.getTime() + rules.noShowAfterHours * hour).toISOString(),
      ],
    ]);
    expect(
      planBookingJobs({ id: "bk", status: "ON_TRIP", pickupAt, returnAt }, rules).map(
        (job) => job.name,
      ),
    ).toEqual(["late_return"]);
  });
});

describe("job queue", () => {
  it("keeps a running job and claims it again after the lock is stale", async () => {
    const queue = memoryJobQueue();
    const now = new Date("2026-12-01T04:00:00.000Z");
    await queue.upsert({
      name: "release_unpaid",
      bookingId: "bk",
      runAt: now,
    });
    const first = await queue.claim(now, new Date(now.getTime() - STALE_LOCK_MS));
    const held = await queue.claim(now, new Date(now.getTime() - STALE_LOCK_MS));
    const later = new Date(now.getTime() + STALE_LOCK_MS);
    const again = await queue.claim(later, new Date(later.getTime() - STALE_LOCK_MS));
    expect(held).toBeNull();
    expect(again?.id).toBe(first?.id);
    expect(again?.attempts).toBe(2);
  });
});

describe("notification templates", () => {
  it("sends push and SMS once, and posts the Expo push request", async () => {
    const log = memoryNoticeLog();
    const sms: string[] = [];
    const notifier = createNotifier({
      sms: {
        async send(_phone, body) {
          sms.push(body);
        },
      },
      push: {
        async send() {
          return undefined;
        },
      },
      log,
    });
    const message = {
      userId: "customer-1",
      phone: "+910000000001",
      pushToken: "ExponentPushToken[rider]",
      template: "pickup_customer" as const,
      bookingId: "bk",
      when: "2 Dec, 10:00",
    };
    await notifier.send(message);
    await notifier.send(message);
    expect(sms).toEqual(["Pickup reminder. Your vehicle pickup is at 2 Dec, 10:00."]);
    expect(log.rows.map((row) => row.channel).sort()).toEqual(["in_app", "push", "sms"]);

    let posted: { url?: string; to?: string; dataUrl?: string } = {};
    const expo = createExpoPush(async (url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        to: string;
        data?: { url?: string };
      };
      posted = { url: String(url), to: body.to, dataUrl: body.data?.url };
      return new Response("{}", { status: 200 });
    });
    await expo.send("ExponentPushToken[rider]", {
      title: "Pickup reminder",
      body: "Your vehicle pickup is at 2 Dec, 10:00.",
      path: "/bookings/bk",
    });
    expect(posted.url).toBe("https://exp.host/--/api/v2/push/send");
    expect(posted.to).toBe("ExponentPushToken[rider]");
    expect(posted.dataUrl).toBe("/bookings/bk");
    const down = createExpoPush(async () => new Response("secret", { status: 500 }));
    await expect(
      down.send("ExponentPushToken[rider]", { title: "Pickup reminder", body: "Hi" }),
    ).rejects.toMatchObject({ statusCode: 502, message: "Push request failed" });
  });

  it("keeps an in-app update when there is no phone and no push token", async () => {
    const log = memoryNoticeLog();
    const notifier = createNotifier({
      sms: { async send() {} },
      push: { async send() {} },
      log,
    });
    await notifier.send({
      userId: "customer-1",
      template: "booking_event",
      bookingId: "bk",
      when: "",
      notice: { title: "Booking confirmed", body: "Partner accepted" },
      path: "/bookings/bk",
    });
    expect(log.rows).toEqual([
      {
        key: "booking_event:bk:customer-1:in_app",
        channel: "in_app",
        title: "Booking confirmed",
        body: "Partner accepted",
        href: "/bookings/bk",
      },
    ]);
  });
});

describe("booking jobs", () => {
  it("releases an unpaid lock when the hold ends, and not before", async () => {
    const { runner, store, customer, settings } = world();
    const pickupAt = new Date("2026-12-03T04:30:00.000Z");
    const started = new Date("2026-12-02T04:30:00.000Z");
    const created = await runner.bookings.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt: new Date(pickupAt.getTime() + hour) },
      started,
    );
    const holdEnds = new Date(started.getTime() + settings.paymentHoldMinutes * 60_000);
    await runner.jobs.tick(new Date(holdEnds.getTime() - 1_000));
    expect(store.bookings[0]?.status).toBe("PAYMENT_PENDING");
    expect(store.locks).toHaveLength(1);
    await runner.jobs.tick(holdEnds);
    await runner.jobs.tick(holdEnds);
    expect(store.bookings.find((row) => row.id === created.id)?.status).toBe("EXPIRED");
    expect(store.locks).toHaveLength(0);
    expect(
      store.bookings
        .find((row) => row.id === created.id)
        ?.statusHistory.filter((row) => row.to === "EXPIRED"),
    ).toHaveLength(1);
  });

  it("expires an unanswered request at the shop-hours deadline and refunds the fee", async () => {
    const { runner, store, customer, settings, sent } = world();
    const sunday = new Date("2026-11-29T04:00:00.000Z");
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const created = await runner.bookings.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt: new Date(pickupAt.getTime() + hour) },
      sunday,
    );
    await runner.bookings.markFeeCaptured(created.id, sunday);
    const acceptBy = acceptDeadline(
      sunday,
      settings.partnerAcceptMinutes,
      guwahatiOpeningHours(),
    );
    await runner.jobs.tick(new Date(acceptBy.getTime() - 60_000));
    expect(store.bookings[0]?.status).toBe("REQUESTED");
    await runner.jobs.tick(acceptBy);
    expect(store.bookings[0]?.status).toBe("EXPIRED");
    expect(store.locks).toHaveLength(0);
    expect(store.refunds[0]?.amountPaise).toBe(created.price.bookingFeePaise);
    expect(sent.some((row) => row.body.includes("will be refunded"))).toBe(true);
  });

  it("does not expire a request the partner already accepted", async () => {
    const { runner, store, customer, partner } = world();
    const now = new Date("2026-11-30T04:30:00.000Z");
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const created = await runner.bookings.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt: new Date(pickupAt.getTime() + hour) },
      now,
    );
    await runner.bookings.markFeeCaptured(created.id, now);
    await runner.jobs.tick(now);
    await runner.bookings.accept(partner, created.id, now);
    const saved = store.bookings[0];
    if (!saved?.acceptBy) throw new Error("missing deadline");
    await runner.jobs.tick(saved.acceptBy);
    expect(saved.status).toBe("CONFIRMED");
  });

  it("reminds both sides and alerts admin only when the partner does not confirm", async () => {
    const { runner, customer, partner, settings, sent } = world();
    const now = new Date("2026-11-30T04:30:00.000Z");
    const pickupAt = new Date(now.getTime() + 2 * settings.pickupReminderHours * hour);
    const created = await runner.bookings.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt: new Date(pickupAt.getTime() + hour) },
      now,
    );
    await runner.bookings.markFeeCaptured(created.id, now);
    await runner.bookings.accept(partner, created.id, now);
    const reminder = new Date(pickupAt.getTime() - settings.pickupReminderHours * hour);
    await runner.jobs.tick(reminder);
    const texts = sent.map((row) => row.body);
    expect(texts.some((body) => body.includes(kolkataLabel(pickupAt)))).toBe(true);
    expect(texts.some((body) => body.includes("Confirm the vehicle is ready"))).toBe(
      true,
    );
    expect(texts.some((body) => body.includes("No ready confirmation"))).toBe(false);

    const readyAt = new Date(reminder.getTime() + settings.readyReplyMinutes * 60_000);
    await runner.jobs.tick(readyAt);
    expect(sent.some((row) => row.body.includes("No ready confirmation"))).toBe(true);
  });

  it("skips the admin alert after the partner confirms the vehicle", async () => {
    const { runner, customer, partner, settings, sent } = world();
    const now = new Date("2026-11-30T04:30:00.000Z");
    const pickupAt = new Date(now.getTime() + 2 * settings.pickupReminderHours * hour);
    const created = await runner.bookings.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt: new Date(pickupAt.getTime() + 2 * hour),
      },
      now,
    );
    await runner.bookings.markFeeCaptured(created.id, now);
    await runner.bookings.accept(partner, created.id, now);
    const confirmed = await runner.bookings.confirmReady(partner, created.id, now);
    await expect(
      runner.bookings.confirmReady(customer, created.id, now),
    ).rejects.toBeInstanceOf(HttpError);
    const again = await runner.bookings.confirmReady(
      partner,
      created.id,
      new Date(now.getTime() + 60_000),
    );
    expect(again.readyConfirmedAt).toEqual(confirmed.readyConfirmedAt);
    const reminder = new Date(pickupAt.getTime() - settings.pickupReminderHours * hour);
    await runner.jobs.tick(
      new Date(reminder.getTime() + settings.readyReplyMinutes * 60_000),
    );
    expect(sent.some((row) => row.body.includes("No ready confirmation"))).toBe(false);
  });

  it("marks a no-show after the stored window and keeps the fee", async () => {
    const { runner, store, customer, partner, settings } = world();
    const now = new Date("2026-11-30T04:30:00.000Z");
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const created = await runner.bookings.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt,
        returnAt: new Date(pickupAt.getTime() + 2 * hour),
      },
      now,
    );
    await runner.bookings.markFeeCaptured(created.id, now);
    await runner.bookings.accept(partner, created.id, now);
    await runner.bookings.markNoShow(created.id, pickupAt);
    expect(store.bookings[0]?.status).toBe("CONFIRMED");
    const due = new Date(pickupAt.getTime() + settings.noShowAfterHours * hour);
    await runner.jobs.tick(due);
    expect(store.bookings[0]?.status).toBe("NO_SHOW");
    expect(store.refunds).toHaveLength(0);
    expect(store.locks).toHaveLength(0);
  });

  it("warns the rider and the next customer when a return is late", async () => {
    const { runner, store, customer, partner, settings, sent } = world();
    const now = new Date("2026-11-30T04:30:00.000Z");
    const pickupAt = new Date("2026-12-04T04:30:00.000Z");
    const returnAt = new Date(pickupAt.getTime() + 2 * hour);
    const created = await runner.bookings.create(
      customer,
      { vehicleId: "vehicle-1", pickupAt, returnAt },
      now,
    );
    await runner.bookings.markFeeCaptured(created.id, now);
    await runner.bookings.accept(partner, created.id, now);
    await store.transaction(async (ops) => {
      const booking = await ops.booking(created.id);
      if (!booking) throw new Error("missing booking");
      transitionBooking(booking, {
        to: "ON_TRIP",
        actorId: partner.userId,
        role: "partner",
        reason: "Handed over",
        at: pickupAt,
      });
      await ops.saveBooking(booking);
    });
    const nextPickup = new Date(returnAt.getTime() + settings.bookingGapMinutes * 60_000);
    const next = await runner.bookings.create(
      customer,
      {
        vehicleId: "vehicle-1",
        pickupAt: nextPickup,
        returnAt: new Date(nextPickup.getTime() + hour),
      },
      now,
    );
    await runner.bookings.markFeeCaptured(next.id, now);
    await runner.bookings.accept(partner, next.id, now);
    await runner.jobs.tick(returnAt);
    const bodies = sent.map((row) => row.body);
    expect(
      bodies.some((body) => body.includes(`return due at ${kolkataLabel(returnAt)}`)),
    ).toBe(true);
    expect(
      bodies.some((body) => body.includes(`your ${kolkataLabel(nextPickup)} pickup`)),
    ).toBe(true);
  });
});

describe("job HTTP", () => {
  const stack = testCatalog(env);
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  it("requires a signed-in partner to confirm a vehicle and a user to save a push token", async () => {
    const ready = await request(app)
      .post("/bookings/aaaaaaaaaaaaaaaaaaaaaaaa/ready")
      .send({});
    const token = await request(app)
      .post("/notifications/push-token")
      .send({ token: "ExponentPushToken[rider]" });
    expect(ready.status).toBe(401);
    expect(token.status).toBe(401);
  });
});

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
  const contacts = new Map<string, JobContact>([
    [
      "customer-1",
      {
        userId: "customer-1",
        phone: customer.phone,
        pushToken: "ExponentPushToken[rider]",
      },
    ],
    [
      "partner-user",
      {
        userId: "partner-user",
        phone: partner.phone,
        pushToken: "ExponentPushToken[shop]",
      },
    ],
  ]);
  const sent: { body: string }[] = [];
  const push: PushSender = {
    async send(_token, notice) {
      sent.push({ body: notice.body });
    },
  };
  const bookings = createBookingService(store);
  const payments = createPaymentService({
    bookings,
    ledger: memoryPaymentLedger(store),
    gateway: {
      async createOrder(input) {
        return { id: "order_job", amountPaise: input.amountPaise, currency: "INR" };
      },
      async refund(input) {
        return { id: "rfnd_job", amountPaise: input.amountPaise, status: "pending" };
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
  });
  const jobs = createJobRunner({
    queue: memoryJobQueue(),
    source: memoryJobSource(
      store,
      contacts,
      [
        {
          userId: "admin-1",
          phone: "+910000000003",
          pushToken: "ExponentPushToken[admin]",
        },
      ],
      {
        pickupReminderHours: settings.pickupReminderHours,
        readyReplyMinutes: settings.readyReplyMinutes,
        noShowAfterHours: settings.noShowAfterHours,
      },
    ),
    bookings,
    payments,
    notifier: createNotifier({
      sms: {
        async send(_phone, body) {
          sent.push({ body });
        },
      },
      push,
      log: memoryNoticeLog(),
    }),
  });
  return { runner: { jobs, bookings }, store, customer, partner, settings, sent };
}
