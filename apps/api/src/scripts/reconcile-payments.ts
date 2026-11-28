import mongoose from "mongoose";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { createBookingService } from "../domain/booking.js";
import { mongoBookingStore } from "../domain/booking-mongo.js";
import { mongoPaymentLedger } from "../domain/payment-mongo.js";
import { createPaymentService } from "../domain/payments.js";
import { calendarDay } from "../domain/expiry.js";
import { createRazorpayGateway } from "../domain/razorpay.js";
import { createLogger } from "../http/logger.js";
import "../models/index.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const arg = process.argv.find((item) => item.startsWith("--date="));
const today = calendarDay(new Date());
const day =
  arg?.slice("--date=".length) ||
  calendarDay(new Date(Date.parse(`${today}T12:00:00+05:30`) - 24 * 60 * 60 * 1000));

try {
  await connectDb(env.MONGODB_URI, logger);
  const payments = createPaymentService({
    bookings: createBookingService(mongoBookingStore()),
    ledger: mongoPaymentLedger(),
    gateway: createRazorpayGateway(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET),
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  });
  const report = await payments.reconcile(day);
  logger.info({ day, ...report }, "Payment reconciliation finished");
} catch (error: unknown) {
  logger.fatal({ err: error }, "Payment reconciliation failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
