import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { currentTotp, encryptSecret, hashPassword } from "../auth/crypto.js";
import { MemoryAuthStores } from "../auth/memory.js";
import { authPolicy, secretsFromEnv } from "../auth/secrets.js";
import { AuthService, type Actor } from "../auth/service.js";
import { createApp } from "../app.js";
import { HttpError } from "../http/errors.js";
import { loadEnv } from "../config/env.js";
import { distanceMetres } from "../domain/price.js";
import { createBookingService } from "../domain/booking.js";
import { MemoryBookingStore } from "../domain/booking-memory.js";
import type { PriceSettings } from "../domain/booking-store.js";
import { createCatalogService } from "../domain/catalog.js";
import { MemoryCatalog } from "../domain/catalog-memory.js";
import { VEHICLE_PAPERS } from "../domain/expiry.js";
import { createHandoverService } from "../domain/handover.js";
import {
  createJobRunner,
  memoryJobQueue,
  memoryJobSource,
  type JobContact,
} from "../domain/jobs.js";
import { memoryPaymentLedger } from "../domain/payment-ledger.js";
import { createPaymentService } from "../domain/payments.js";
import { createNotifier } from "../domain/notifier.js";
import type { RazorpayGateway } from "../domain/razorpay.js";
import { createTripService } from "../domain/trip.js";
import { selectAvailable, type OwnedPaper } from "../domain/availability.js";
import type { SearchHandlers } from "../routes/search.js";
import { Settings, initialSettings } from "../models/system.js";
import { memoryPushTokens } from "../routes/notifications.js";
import { guwahatiOpeningHours } from "../seed/guwahati.js";
import { createHandoverPhotos } from "../storage/handover-photos.js";
import { MemoryObjectStorage } from "../storage/memory.js";
import type { ObjectStorage } from "../storage/r2.js";
import { createUploadService } from "../storage/uploads.js";
import { testEnv } from "../../test/env-fixture.js";

const stateDir = process.env.E2E_STATE_DIR;
const webOrigin = process.env.E2E_WEB_ORIGIN;
const port = process.env.PORT;
if (!stateDir || !webOrigin || !port) {
  throw new Error("E2E_STATE_DIR, E2E_WEB_ORIGIN, and PORT are required");
}

const env = loadEnv({
  ...testEnv,
  NODE_ENV: "test",
  PORT: port,
  CORS_ORIGINS: webOrigin,
  LOG_LEVEL: "silent",
  RATE_LIMIT_MAX: "10000",
  OTP_IP_LIMIT: "1000",
});

class FileSms {
  constructor(private readonly file: string) {}

  async send(phone: string, body: string): Promise<void> {
    const code = /\b(\d{6})\b/.exec(body)?.[1];
    if (!code) return;
    const rows = readJson(this.file);
    rows.push({ phone, code, at: new Date().toISOString() });
    writeFileSync(this.file, JSON.stringify(rows));
  }
}

class LocalStorage extends MemoryObjectStorage implements ObjectStorage {
  constructor(private readonly origin: string) {
    super();
  }

  override async presignPut(input: {
    bucket: "private" | "public";
    key: string;
    contentType: string;
    contentLength: number;
    expiresIn: number;
  }): Promise<string> {
    const url = new URL("/e2e/blobs", this.origin);
    url.searchParams.set("bucket", input.bucket);
    url.searchParams.set("key", input.key);
    return url.toString();
  }

  override async presignGet(key: string, expiresIn: number): Promise<string> {
    const url = new URL("/e2e/blobs", this.origin);
    url.searchParams.set("bucket", "private");
    url.searchParams.set("key", key);
    url.searchParams.set("expires", String(expiresIn));
    return url.toString();
  }
}

const apiOrigin = `http://127.0.0.1:${port}`;
const smsFile = path.join(stateDir, "sms.json");
const runtimeFile = path.join(stateDir, "runtime.json");
mkdirSync(stateDir, { recursive: true });
writeFileSync(smsFile, "[]");

const sms = new FileSms(smsFile);
const authStores = new MemoryAuthStores();
const adminSecret = randomBytes(20);
const auth = new AuthService(authStores, sms, authPolicy(env), secretsFromEnv(env));
const loaded = new Settings(initialSettings);
const priced = priceSettings(loaded);
const store = new MemoryBookingStore(priced);
const catalogMemory = new MemoryCatalog();
const catalog = createCatalogService(catalogMemory);
const storage = new LocalStorage(apiOrigin);
const uploads = createUploadService(storage, {
  maxBytes: env.MAX_UPLOAD_BYTES,
  expiresIn: env.PRESIGN_TTL_SECONDS,
});
const photos = createHandoverPhotos(storage);
const bookings = createBookingService(store);
let orderCount = 0;
const gateway: RazorpayGateway = {
  async createOrder(input) {
    orderCount += 1;
    return {
      id: `order_e2e_${orderCount}`,
      amountPaise: input.amountPaise,
      currency: "INR",
    };
  },
  async refund(input) {
    return {
      id: `rfnd_e2e_${input.idempotencyKey}`,
      amountPaise: input.amountPaise,
      status: "pending",
    };
  },
  async listPayments() {
    return [];
  },
  async listRefunds() {
    return [];
  },
};
const paidExtension: {
  apply: (
    bookingId: string,
    amountPaise: number,
    paymentId: string,
    now: Date,
  ) => Promise<void>;
} = {
  async apply() {},
};
const payments = createPaymentService({
  bookings,
  ledger: memoryPaymentLedger(store),
  gateway,
  keyId: env.RAZORPAY_KEY_ID,
  keySecret: env.RAZORPAY_KEY_SECRET,
  webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  onExtraFeePaid: (bookingId, amountPaise, paymentId, now) =>
    paidExtension.apply(bookingId, amountPaise, paymentId, now),
});
const handovers = createHandoverService({
  store,
  photos,
  ttlMs: env.OTP_TTL_MS,
  maxAttempts: env.OTP_MAX_ATTEMPTS,
  encryptionKey: Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64"),
});
const trips = createTripService({
  store,
  photos,
  alerts: { async shareSos() {} },
  charge: (actor, bookingId, amountPaise) =>
    payments.payExtra(actor, bookingId, amountPaise),
});
paidExtension.apply = async (bookingId, amountPaise, paymentId, now) => {
  await trips.applyPaidExtension(bookingId, amountPaise, paymentId, now);
};

const customerId = "a".repeat(24);
const partnerUserId = "b".repeat(24);
const adminId = "c".repeat(24);
const phones = {
  customer: "+919876510001",
  partner: "+919876510002",
  admin: "+919876510003",
};
/**
 * Every sample account signs in with this password, so a restart (which wipes the
 * in-memory data) never locks you out. Local test server only. Override with
 * E2E_TEST_PASSWORD.
 */
const testPassword = process.env.E2E_TEST_PASSWORD || "dwijo-test-1";

const fleet = await seed();
const contacts = new Map<string, JobContact>([
  [customerId, { userId: customerId, phone: phones.customer }],
  [partnerUserId, { userId: partnerUserId, phone: phones.partner }],
  [adminId, { userId: adminId, phone: phones.admin }],
]);
const jobs = createJobRunner({
  queue: memoryJobQueue(),
  source: memoryJobSource(store, contacts, [contacts.get(adminId)!], store.settings),
  bookings,
  payments,
  notifier: createNotifier({
    sms: { async send() {} },
    push: { async send() {} },
    log: {
      async claim() {
        return true;
      },
      async release() {},
    },
  }),
});

const extras = express.Router();
extras.put(
  "/e2e/blobs",
  express.raw({ type: () => true, limit: "12mb" }),
  async (req, res) => {
    const bucket = req.query.bucket === "public" ? "public" : "private";
    const key = typeof req.query.key === "string" ? req.query.key : "";
    if (key === "" || key.includes("..")) {
      res.status(400).end();
      return;
    }
    const type =
      (req.header("content-type") ?? "application/octet-stream").split(";")[0] ?? "";
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    await storage.write(bucket, key, body, type.trim());
    res.status(200).end();
  },
);
extras.get("/e2e/totp", (_req, res) => {
  res.json({ code: currentTotp(adminSecret, new Date()) });
});
extras.get("/e2e/blobs", async (req, res) => {
  const bucket = req.query.bucket === "public" ? "public" : "private";
  const key = typeof req.query.key === "string" ? req.query.key : "";
  if (key === "" || key.includes("..")) {
    res.status(400).end();
    return;
  }
  const stored = await storage.head(bucket, key);
  if (!stored) {
    res.status(404).end();
    return;
  }
  res.setHeader("content-type", stored.contentType);
  res.send(await storage.read(bucket, key));
});
extras.get("/e2e/bookings/:id", (req, res) => {
  const id = typeof req.params.id === "string" ? req.params.id : "";
  const booking = store.bookings.find((row) => row.id === id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found" });
    return;
  }
  const payment = store.payments.find((row) => row.bookingId === id);
  const requested = [...booking.statusHistory]
    .reverse()
    .find((event) => event.to === "REQUESTED");
  res.json({
    status: booking.status,
    orderId: payment?.razorpayOrderId ?? null,
    amountPaise: payment?.amountPaise ?? null,
    acceptBy: booking.acceptBy?.toISOString() ?? null,
    requestedAt: requested?.at.toISOString() ?? null,
    pickupAt: booking.pickupAt.toISOString(),
    partnerAcceptMinutes: store.settings.partnerAcceptMinutes,
    noShowAfterHours: store.settings.noShowAfterHours,
    handoverPhotoMin: store.settings.handoverPhotoMin,
    fullRefundCancelHours: store.settings.fullRefundCancelHours,
  });
});
extras.post("/e2e/tick", async (req, res) => {
  const at = new Date(typeof req.body?.at === "string" ? req.body.at : "");
  if (Number.isNaN(at.getTime())) {
    res.status(400).json({ error: "Invalid time" });
    return;
  }
  const ran = await jobs.tick(at);
  res.json({ ran });
});

const app = createApp(
  env,
  auth,
  catalog,
  uploads,
  async () => store.settings.carsEnabled,
  bookings,
  payments,
  memoryPushTokens(),
  handovers,
  trips,
  fleet.handlers,
  extras,
);

writeFileSync(
  runtimeFile,
  JSON.stringify({
    api: apiOrigin,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    adminSecret: adminSecret.toString("base64"),
    phones,
    vehicle: { brand: "Honda", model: "Activa", id: fleet.vehicleId },
    settings: store.settings,
  }),
);

app.listen(env.PORT, "127.0.0.1", () => {
  process.stdout.write(`e2e api listening on ${apiOrigin}\n`);
});

async function seed(): Promise<{ handlers: SearchHandlers; vehicleId: string }> {
  authStores.users.add({
    id: customerId,
    phone: phones.customer,
    name: "Mina",
    role: "customer",
    status: "active",
  });
  authStores.users.add({
    id: partnerUserId,
    phone: phones.partner,
    name: "Rama",
    role: "partner",
    status: "active",
  });
  authStores.users.add({
    id: adminId,
    phone: phones.admin,
    name: "Ada",
    role: "admin",
    status: "active",
  });
  await authStores.factors.insert({
    userId: adminId,
    ...encryptSecret(adminSecret, Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64")),
  });
  const passwordSecret = await hashPassword(testPassword, secretsFromEnv(env).otpPepper);
  for (const id of [customerId, partnerUserId, adminId]) {
    await authStores.users.setPassword(id, passwordSecret);
  }
  catalogMemory.addUser({
    id: partnerUserId,
    role: "customer",
    verificationStatus: "approved",
    reviewReason: "",
  });
  const shop = await catalog.registerPartner(
    { userId: partnerUserId, role: "customer", phone: phones.partner },
    "Riverside Scooters",
  );
  const admin: Actor = { userId: adminId, role: "admin", phone: phones.admin };
  const partner: Actor = {
    userId: partnerUserId,
    role: "partner",
    phone: phones.partner,
  };
  await catalog.review(
    admin,
    { kind: "partner", id: shop.id },
    "approve",
    "Ready",
    new Date(),
  );
  const point = await catalog.addPickupPoint(partner, {
    name: "Station Road shop",
    address: "Station Road, Guwahati",
    latitude: 26.1445,
    longitude: 91.7362,
    openingHours: guwahatiOpeningHours(),
    rules: [
      "Bring your original driving licence and one photo ID.",
      "Helmet is included. Wear it at all times.",
      "No riding outside Guwahati without asking us first.",
    ],
  });
  const vehicle = await catalog.createVehicle(
    partner,
    {
      pickupPointId: point.id,
      type: "scooter",
      brand: "Honda",
      model: "Activa",
      registrationNumber: "AS16E2001",
      photos: [`photos/${partnerUserId}/activa.jpg`],
      pricePerHourPaise: 10_000,
      pricePerDayPaise: 50_000,
      pricePerWeekPaise: 300_000,
      depositPaise: 20_000,
      includedKmPerDay: 80,
      extraKmRatePaise: 500,
      lateFeePerHourPaise: 2_000,
      fuelRule: "full_to_full",
    },
    false,
  );
  await catalog.review(
    admin,
    { kind: "vehicle", id: vehicle.id },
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
    id: vehicle.id,
    partnerId: shop.id,
    pickupPointId: point.id,
    type: "scooter",
    status: "approved",
    listed: true,
    pricePerHourPaise: vehicle.pricePerHourPaise,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    pricePerWeekPaise: vehicle.pricePerWeekPaise,
    depositPaise: vehicle.depositPaise,
    includedKmPerDay: vehicle.includedKmPerDay,
    extraKmRatePaise: vehicle.extraKmRatePaise,
    lateFeePerHourPaise: vehicle.lateFeePerHourPaise,
  });
  store.pickups.push({
    id: point.id,
    partnerId: shop.id,
    latitude: point.latitude,
    longitude: point.longitude,
    openingHours: point.openingHours,
  });
  const papers: OwnedPaper[] = [
    ...VEHICLE_PAPERS.map((type) => ({
      ownerId: vehicle.id,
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
  ];
  store.papers.push(...papers);
  store.licences.push({
    userId: customerId,
    vehicleTypes: ["scooter"],
    reviewStatus: "approved",
    expiresAt,
  });
  const card = {
    id: vehicle.id,
    type: vehicle.type,
    brand: vehicle.brand,
    model: vehicle.model,
    registrationNumber: vehicle.registrationNumber,
    pricePerHourPaise: vehicle.pricePerHourPaise,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    pricePerWeekPaise: vehicle.pricePerWeekPaise,
    depositPaise: vehicle.depositPaise,
    includedKmPerDay: vehicle.includedKmPerDay,
    extraKmRatePaise: vehicle.extraKmRatePaise,
    lateFeePerHourPaise: vehicle.lateFeePerHourPaise,
    fuelRule: vehicle.fuelRule,
    photos: [],
    rating: null,
    reviewCount: 0,
    partner: { id: shop.id, shopName: shop.shopName },
    pickupPoint: {
      id: point.id,
      name: point.name,
      address: point.address,
      latitude: point.latitude,
      longitude: point.longitude,
      openingHours: point.openingHours.map((hour) => ({
        day: hour.day,
        closed: hour.closed,
        opens: hour.opens ?? null,
        closes: hour.closes ?? null,
      })),
      rules: point.rules ?? [],
    },
  };
  const handlers: SearchHandlers = {
    async search(input) {
      const distanceKm =
        Math.round(
          (distanceMetres(
            { latitude: input.origin.latitude, longitude: input.origin.longitude },
            { latitude: point.latitude, longitude: point.longitude },
          ) /
            1000) *
            100,
        ) / 100;
      const typeOk =
        input.type != null
          ? card.type === input.type
          : store.settings.carsEnabled || card.type !== "car";
      const minOk =
        input.minPricePerDayPaise == null ||
        card.pricePerDayPaise >= input.minPricePerDayPaise;
      const maxOk =
        input.maxPricePerDayPaise == null ||
        card.pricePerDayPaise <= input.maxPricePerDayPaise;
      const partnerOk = input.partnerId == null || input.partnerId === shop.id;
      if (!typeOk || !minOk || !maxOk || !partnerOk) {
        return { origin: input.origin, vehicles: [] };
      }
      const kept = selectAvailable({
        candidates: [
          {
            vehicleId: vehicle.id,
            partnerId: shop.id,
            listed: true,
            vehicleStatus: "approved",
            partnerStatus: "approved",
            distanceKm,
            pricePerDayPaise: card.pricePerDayPaise,
            rating: null,
            reviewCount: 0,
          },
        ],
        papers,
        bookings: store.bookings.map((row) => ({
          vehicleId: row.vehicleId,
          status: row.status,
          pickupAt: row.pickupAt,
          returnAt: row.returnAt,
        })),
        locks: store.locks.map((row) => ({
          vehicleId: row.vehicleId,
          purpose: row.purpose,
          from: row.from,
          to: row.to,
          expiresAt: row.expiresAt,
        })),
        pickupAt: input.pickupAt,
        returnAt: input.returnAt,
        gapMinutes: store.settings.bookingGapMinutes,
        now: new Date(),
        sort: input.sort,
      });
      return {
        origin: input.origin,
        vehicles: kept.map((row) => ({ ...card, distanceKm: row.distanceKm })),
      };
    },
    async vehicle(id) {
      if (id !== vehicle.id) throw new HttpError(404, "Vehicle not found");
      return card;
    },
    async partner(id) {
      if (id !== shop.id) throw new HttpError(404, "Partner not found");
      return {
        id: shop.id,
        shopName: shop.shopName,
        phone: phones.partner,
        rating: null,
        reviewCount: 0,
        pickupPoints: [card.pickupPoint],
        vehicles: [card],
      };
    },
  };
  return { handlers, vehicleId: vehicle.id };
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

function readJson(file: string): { phone: string; code: string; at: string }[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as {
      phone: string;
      code: string;
      at: string;
    }[];
  } catch {
    return [];
  }
}
