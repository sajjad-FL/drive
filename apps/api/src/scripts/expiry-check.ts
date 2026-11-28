import mongoose from "mongoose";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { mongoCatalogStores } from "../domain/catalog-mongo.js";
import { CLOSED_ACCOUNT_STATUSES } from "../domain/booking-status.js";
import { applyExpiry, purgeIdDocuments } from "../domain/expiry-job.js";
import { createLogger } from "../http/logger.js";
import { refreshPublicCatalog } from "../http/refresh-catalog.js";
import { Booking } from "../models/booking.js";
import "../models/index.js";
import { Settings, initialSettings } from "../models/system.js";
import { createR2Storage } from "../storage/r2.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  await connectDb(env.MONGODB_URI, logger);
  const settings = await Settings.findOne({ key: initialSettings.key });
  if (!settings) throw new Error("Settings are missing. Seed the database once.");
  const storedDays = settings.documentWarnDays ?? [];
  if (storedDays.length === 0) {
    settings.documentWarnDays = [...initialSettings.documentWarnDays];
    await settings.save();
  }
  const stores = mongoCatalogStores();
  const storage = createR2Storage(env);
  const now = new Date();
  const removed = await purgeIdDocuments(
    stores,
    now,
    settings.idDocumentRetentionDays ?? initialSettings.idDocumentRetentionDays,
    await openOwnerIds(),
    (key) => storage.remove("private", key),
  );
  const summary = await applyExpiry(stores, now, settings.documentWarnDays);
  if (summary.hidden > 0 || removed > 0) refreshPublicCatalog();
  logger.info({ ...summary, removed }, "Document expiry check finished");
} catch (error: unknown) {
  logger.fatal({ err: error }, "Document expiry check failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

async function openOwnerIds(): Promise<Set<string>> {
  const rows = await Booking.find({ status: { $nin: [...CLOSED_ACCOUNT_STATUSES] } })
    .select("customerId partnerId")
    .lean();
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(String(row.customerId));
    ids.add(String(row.partnerId));
  }
  return ids;
}
