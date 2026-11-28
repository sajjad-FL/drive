import mongoose from "mongoose";
import { provisionAdmin } from "../auth/admin.js";
import { mongoAuthStores } from "../auth/mongo.js";
import { secretsFromEnv } from "../auth/secrets.js";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { createLogger } from "../http/logger.js";
import "../models/index.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  const phone = flag("--phone");
  const name = flag("--name");
  await connectDb(env.MONGODB_URI, logger);
  const stores = mongoAuthStores();
  const result = await provisionAdmin(
    { phone, name },
    stores.users,
    stores.factors,
    secretsFromEnv(env).encryptionKey,
  );
  process.stdout.write(
    `Admin created for ${phone}\nAdd this to an authenticator app now. It is shown once.\n${result.otpauthUrl}\n`,
  );
  logger.info({ phone }, "Admin account created");
} catch (error: unknown) {
  logger.fatal(safeMessage(error));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

function flag(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error(`Pass ${name}. Example: --phone +919876543210 --name "Ada Admin"`);
  }
  return value;
}

function safeMessage(error: unknown): string {
  if (!(error instanceof Error) || error.message.includes("otpauth")) {
    return "Admin creation failed";
  }
  return error.message;
}
