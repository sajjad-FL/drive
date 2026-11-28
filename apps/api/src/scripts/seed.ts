import mongoose from "mongoose";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { createLogger } from "../http/logger.js";
import "../models/index.js";
import { applySeed } from "../seed/kokrajhar.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  await connectDb(env.MONGODB_URI, logger);
  const counts = await applySeed();
  const names = Object.keys(mongoose.models);
  for (const name of names) {
    const model = mongoose.models[name];
    if (model) await model.createIndexes();
  }
  logger.info(counts, "Seeded Kokrajhar test data");
} catch (error: unknown) {
  logger.fatal({ err: error }, "Seed failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
