// Development only. Creates an approved dealer (partner) and an admin whose
// phones are in DEV_LOGIN_PHONES, so both sign in with DEV_LOGIN_CODE.
// Running it again leaves existing accounts as they are.
import mongoose from "mongoose";
import { provisionAdmin } from "../auth/admin.js";
import { mongoAuthStores } from "../auth/mongo.js";
import { secretsFromEnv } from "../auth/secrets.js";
import type { Actor } from "../auth/service.js";
import { loadEnv } from "../config/env.js";
import { connectDb } from "../db/connect.js";
import { mongoCatalogStores } from "../domain/catalog-mongo.js";
import { createCatalogService } from "../domain/catalog.js";
import { createLogger } from "../http/logger.js";
import "../models/index.js";

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  if (env.NODE_ENV === "production") {
    throw new Error("create-dev-accounts never runs in production");
  }
  const [partnerPhone, adminPhone] = [
    flag("--partner", env.devLoginPhones[0]),
    flag("--admin", env.devLoginPhones[1]),
  ];
  for (const phone of [partnerPhone, adminPhone]) {
    if (!env.devLoginPhones.includes(phone)) {
      throw new Error(`Add ${phone} to DEV_LOGIN_PHONES in .env first`);
    }
  }

  await connectDb(env.MONGODB_URI, logger);
  const auth = mongoAuthStores();
  const catalog = createCatalogService(mongoCatalogStores());

  let admin = await auth.users.findByPhone(adminPhone);
  if (!admin) {
    await provisionAdmin(
      { phone: adminPhone, name: "Dev Admin" },
      auth.users,
      auth.factors,
      secretsFromEnv(env).encryptionKey,
    );
    admin = await auth.users.findByPhone(adminPhone);
    say(`Admin created: ${adminPhone}`);
  } else if (admin.role !== "admin") {
    throw new Error(`${adminPhone} already belongs to a ${admin.role} account`);
  } else {
    say(`Admin already exists: ${adminPhone}`);
  }
  if (!admin) throw new Error("Admin was not saved");
  const adminActor: Actor = { userId: admin.id, role: "admin", phone: admin.phone };

  let dealer = await auth.users.findByPhone(partnerPhone);
  if (dealer && dealer.role === "admin") {
    throw new Error(`${partnerPhone} already belongs to an admin account`);
  }
  if (!dealer) dealer = await auth.users.createCustomer(partnerPhone);
  const now = new Date();
  if (dealer.role === "customer") {
    await catalog.review(
      adminActor,
      { kind: "user", id: dealer.id },
      "approve",
      "Dev account",
      now,
    );
    const shop = await catalog.registerPartner(
      { userId: dealer.id, role: "customer", phone: dealer.phone },
      "Dev Motors",
    );
    await catalog.review(
      adminActor,
      { kind: "partner", id: shop.id },
      "approve",
      "Dev account",
      now,
    );
    say(`Dealer created and approved: ${partnerPhone} (shop "Dev Motors")`);
  } else {
    say(`Dealer already exists: ${partnerPhone}`);
  }

  say(`Sign in with the phone number and code ${env.DEV_LOGIN_CODE}.`);
  say(
    `The admin also enters ${env.DEV_LOGIN_CODE} when asked for the authenticator code.`,
  );
} catch (error: unknown) {
  logger.fatal(
    error instanceof Error && !error.message.includes("otpauth")
      ? error.message
      : "Failed",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

function flag(name: string, fallback: string | undefined): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Set DEV_LOGIN_PHONES in .env, or pass ${name} +91XXXXXXXXXX`);
  }
  return value;
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}
