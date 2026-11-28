import mongoose from "mongoose";
import { smsSenderFor } from "../auth/sms.js";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { announceBooking, watchBookings } from "../domain/booking-alerts.js";
import { createBookingService } from "../domain/booking.js";
import { mongoBookingStore } from "../domain/booking-mongo.js";
import { mongoJobQueue, mongoJobSource } from "../domain/job-mongo.js";
import { createJobRunner } from "../domain/jobs.js";
import { createExpoPush, createNotifier, mongoNoticeLog } from "../domain/notifier.js";
import { mongoPaymentLedger } from "../domain/payment-mongo.js";
import { createPaymentService } from "../domain/payments.js";
import { createRazorpayGateway } from "../domain/razorpay.js";
import { createLogger } from "../http/logger.js";
import "../models/index.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  await connectDb(env.MONGODB_URI, logger);
  const notifier = createNotifier({
    sms: smsSenderFor(env.NODE_ENV),
    push: createExpoPush(),
    log: mongoNoticeLog(),
  });
  const bookings = createBookingService(
    watchBookings(mongoBookingStore(), (booking, event) =>
      announceBooking(notifier, booking, event),
    ),
  );
  const payments = createPaymentService({
    bookings,
    ledger: mongoPaymentLedger(),
    gateway: createRazorpayGateway(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET),
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  });
  const ran = await createJobRunner({
    queue: mongoJobQueue(),
    source: mongoJobSource(),
    bookings,
    payments,
    notifier,
  }).tick();
  logger.info({ ran }, "Job tick finished");
} catch (error: unknown) {
  logger.fatal({ err: error }, "Job tick failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
