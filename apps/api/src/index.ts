import { createMongoAuth } from "./auth/mongo.js";
import { smsSenderFor } from "./auth/sms.js";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { connectDb } from "./db/connect.js";
import { mongoCatalogStores } from "./domain/catalog-mongo.js";
import { announceBooking, watchBookings } from "./domain/booking-alerts.js";
import { createBookingService } from "./domain/booking.js";
import { mongoBookingStore } from "./domain/booking-mongo.js";
import { createHandoverService } from "./domain/handover.js";
import { createTripService, mongoTripAlerts } from "./domain/trip.js";
import { mongoPaymentLedger } from "./domain/payment-mongo.js";
import { mongoJobQueue, mongoJobSource, mongoPushTokens } from "./domain/job-mongo.js";
import { createJobRunner } from "./domain/jobs.js";
import { createExpoPush, createNotifier, mongoNoticeLog } from "./domain/notifier.js";
import { mongoInbox } from "./routes/notifications.js";
import { createPaymentService } from "./domain/payments.js";
import { razorpayFromEnv } from "./domain/razorpay.js";
import { createCatalogService } from "./domain/catalog.js";
import { createLogger } from "./http/logger.js";
import { Settings, initialSettings } from "./models/system.js";
import "./models/index.js";
import { createHandoverPhotos } from "./storage/handover-photos.js";
import { createR2Storage } from "./storage/r2.js";
import { createUploadService } from "./storage/uploads.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
if (!env.paymentsEnabled) {
  logger.warn("Razorpay keys are not set. Payments are off: paid bookings return 503.");
}

try {
  await connectDb(env.MONGODB_URI, logger);
  logger.info("MongoDB connected");
  const storage = createR2Storage(env);
  try {
    await storage.applyCors(env.corsOrigins);
    logger.info("Storage CORS limited to the configured web origins");
  } catch (error) {
    if (env.NODE_ENV !== "development") throw error;
    // ponytail: a local OTP check does not need bucket CORS. Production still stops here.
    logger.warn({ err: error }, "Storage CORS skipped");
  }
  const uploads = createUploadService(storage, {
    maxBytes: env.MAX_UPLOAD_BYTES,
    expiresIn: env.PRESIGN_TTL_SECONDS,
  });
  const notifier = createNotifier({
    sms: smsSenderFor(env),
    push: createExpoPush(),
    log: mongoNoticeLog(),
  });
  const bookingStore = watchBookings(mongoBookingStore(), (booking, event) =>
    announceBooking(notifier, booking, event),
  );
  // No Razorpay keys means no payments: bookings go straight to the dealer.
  const bookings = createBookingService(bookingStore, { collectFee: env.paymentsEnabled });
  const handovers = createHandoverService({
    store: bookingStore,
    photos: createHandoverPhotos(storage),
    ttlMs: env.OTP_TTL_MS,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    encryptionKey: Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64"),
  });
  const extra = {
    apply: async (
      _bookingId: string,
      _amountPaise: number,
      _paymentId: string,
      _now: Date,
    ): Promise<void> => undefined,
  };
  const payments = createPaymentService({
    bookings,
    ledger: mongoPaymentLedger(),
    ...razorpayFromEnv(env),
    onExtraFeePaid: (bookingId, amountPaise, paymentId, now) =>
      extra.apply(bookingId, amountPaise, paymentId, now),
  });
  const trips = createTripService({
    store: bookingStore,
    photos: createHandoverPhotos(storage),
    alerts: mongoTripAlerts(notifier),
    charge: (actor, bookingId, amountPaise) =>
      payments.payExtra(actor, bookingId, amountPaise),
  });
  extra.apply = async (bookingId, amountPaise, paymentId, now) => {
    await trips.applyPaidExtension(bookingId, amountPaise, paymentId, now);
  };
  const app = createApp(
    env,
    createMongoAuth(env, smsSenderFor(env)),
    createCatalogService(mongoCatalogStores()),
    uploads,
    carsEnabled,
    bookings,
    payments,
    mongoPushTokens(),
    handovers,
    trips,
    undefined,
    undefined,
    mongoInbox(),
  );
  const jobs = createJobRunner({
    queue: mongoJobQueue(),
    source: mongoJobSource(),
    bookings,
    payments,
    notifier,
    onError(error) {
      logger.error({ err: error }, "Job failed");
    },
  });
  const poll = setInterval(() => {
    void jobs.tick().catch((error: unknown) => {
      logger.error({ err: error }, "Job tick failed");
    });
  }, 15_000);
  poll.unref();
  void jobs.tick().catch((error: unknown) => {
    logger.error({ err: error }, "Job tick failed");
  });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "API listening");
  });

  function shutdown(signal: string): void {
    logger.info({ signal }, "Shutting down");
    clearInterval(poll);
    server.close(() => {
      process.exit(0);
    });
  }

  process.on("SIGINT", () => {
    shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    shutdown("SIGTERM");
  });
} catch (error: unknown) {
  logger.fatal({ err: error }, "API failed to start");
  process.exit(1);
}

async function carsEnabled(): Promise<boolean> {
  const row = await Settings.findOne({ key: "default" }).lean();
  if (typeof row?.carsEnabled === "boolean") return row.carsEnabled;
  return initialSettings.carsEnabled;
}
