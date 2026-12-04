import { rateLimit } from "express-rate-limit";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { AuthService } from "./auth/service.js";
import { createBookingService, type BookingService } from "./domain/booking.js";
import { MemoryBookingStore } from "./domain/booking-memory.js";
import { createHandoverService, type HandoverService } from "./domain/handover.js";
import { createTripService, type TripService } from "./domain/trip.js";
import { memoryPaymentLedger } from "./domain/payment-ledger.js";
import { createPaymentService, type PaymentService } from "./domain/payments.js";
import { razorpayFromEnv } from "./domain/razorpay.js";
import type { CatalogService } from "./domain/catalog.js";
import type { Env } from "./config/env.js";
import { HttpError, errorHandler } from "./http/errors.js";
import { createLogger, requestLogger } from "./http/logger.js";
import { initialSettings } from "./models/system.js";
import { accountRouter } from "./routes/account.js";
import { authRouter } from "./routes/auth.js";
import { bookingRouter } from "./routes/bookings.js";
import { handoverRouter } from "./routes/handover.js";
import { tripRouter } from "./routes/trip.js";
import {
  memoryInbox,
  memoryPushTokens,
  notificationRouter,
  type Inbox,
  type PushTokens,
} from "./routes/notifications.js";
import { paymentRouter } from "./routes/payments.js";
import { catalogRouter } from "./routes/catalog.js";
import { partnerRouter } from "./routes/partner.js";
import { adminRouter } from "./routes/admin.js";
import { healthRouter } from "./routes/health.js";
import { searchRouter, type SearchHandlers } from "./routes/search.js";
import type { UploadService } from "./storage/uploads.js";

export function createApp(
  env: Env,
  auth: AuthService,
  catalog: CatalogService,
  uploads: UploadService,
  carsEnabled: () => Promise<boolean> = async () => false,
  bookings?: BookingService,
  payments?: PaymentService,
  tokens: PushTokens = memoryPushTokens(),
  handovers?: HandoverService,
  trips?: TripService,
  search?: SearchHandlers,
  extras?: express.Router,
  inbox: Inbox = memoryInbox(),
): express.Express {
  const store = new MemoryBookingStore({
    bookingFeeBps: initialSettings.bookingFeeBps,
    paymentHoldMinutes: initialSettings.paymentHoldMinutes,
    partnerAcceptMinutes: initialSettings.partnerAcceptMinutes,
    bookingGapMinutes: initialSettings.bookingGapMinutes,
    fullRefundCancelHours: initialSettings.fullRefundCancelHours,
    lateCancelKeepFeeBps: initialSettings.lateCancelKeepFeeBps,
    freeDateChangeMinHours: initialSettings.freeDateChangeMinHours,
    freeDateChangeCount: initialSettings.freeDateChangeCount,
    breakdownCallMinutes: initialSettings.breakdownCallMinutes,
    breakdownFixHours: initialSettings.breakdownFixHours,
    noShowAfterHours: initialSettings.noShowAfterHours,
    handoverPhotoMin: initialSettings.handoverPhotoMin,
    documentWarnDays: [...initialSettings.documentWarnDays],
    idDocumentRetentionDays: initialSettings.idDocumentRetentionDays,
    pickupReminderHours: initialSettings.pickupReminderHours,
    readyReplyMinutes: initialSettings.readyReplyMinutes,
    deliveryFeePerKmPaise: initialSettings.deliveryFeePerKmPaise,
    carsEnabled: initialSettings.carsEnabled,
  });
  const bookingService = bookings ?? createBookingService(store);
  const extra = {
    apply: async (
      _bookingId: string,
      _amountPaise: number,
      _paymentId: string,
      _now: Date,
    ): Promise<void> => undefined,
  };
  const paymentService =
    payments ??
    createPaymentService({
      bookings: bookingService,
      ledger: memoryPaymentLedger(store),
      ...razorpayFromEnv(env),
      onExtraFeePaid: (bookingId, amountPaise, paymentId, now) =>
        extra.apply(bookingId, amountPaise, paymentId, now),
    });
  const handoverService =
    handovers ??
    createHandoverService({
      store,
      photos: {
        async assertPrivateImages() {
          throw new HttpError(400, "Upload the file before saving it");
        },
      },
      ttlMs: env.OTP_TTL_MS,
      maxAttempts: env.OTP_MAX_ATTEMPTS,
      encryptionKey: Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64"),
    });
  const tripService =
    trips ??
    createTripService({
      store,
      photos: {
        async assertPrivateImages() {
          throw new HttpError(400, "Upload the file before saving it");
        },
      },
      alerts: { async shareSos() {} },
      charge: (actor, bookingId, amountPaise) =>
        paymentService.payExtra(actor, bookingId, amountPaise),
    });
  extra.apply = async (bookingId, amountPaise, paymentId, now) => {
    await tripService.applyPaidExtension(bookingId, amountPaise, paymentId, now);
  };
  const app = express();
  const logger = createLogger(env.LOG_LEVEL);

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(requestLogger(logger));
  app.use((req, res, next) => {
    res.setHeader("x-request-id", String(req.id));
    next();
  });
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      limit: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests" },
      // In development every page the web app renders calls the API from one
      // local address, so the per-IP limit is soon spent. Limits stay on elsewhere.
      skip: (req) =>
        env.NODE_ENV === "development" || req.path === "/webhooks/razorpay",
    }),
  );
  app.use(
    express.json({
      limit: "100kb",
      verify(req, _res, buf) {
        if (req.url?.startsWith("/webhooks/razorpay")) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    }),
  );

  app.use(healthRouter);
  app.use(authRouter(env, auth, tokens));
  app.use(accountRouter(auth, bookingService, catalog, uploads, tokens));
  app.use(catalogRouter(env, auth, catalog, uploads, carsEnabled));
  app.use(searchRouter(env, search));
  app.use(bookingRouter(auth, bookingService, paymentService));
  app.use(partnerRouter(auth, catalog, bookingService));
  app.use(adminRouter(auth, catalog, bookingService, uploads, env));
  app.use(handoverRouter(auth, handoverService));
  app.use(tripRouter(auth, tripService, paymentService));
  app.use(paymentRouter(auth, paymentService));
  app.use(notificationRouter(auth, tokens, inbox));
  if (extras) app.use(extras);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler(env));

  return app;
}
