import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { roleSchema, type Role } from "@drivekhom/shared";

const ISSUER = "drivekhom";
const AUDIENCE = "drivekhom-access";

export type AccessSession = {
  userId: string;
  role: Role;
  phone: string;
};

export function homeFor(role: Role): "/account" | "/partner" | "/admin" {
  if (role === "partner") return "/partner";
  if (role === "admin") return "/admin";
  return "/account";
}

export function allows(role: Role, area: "account" | "partner" | "admin"): boolean {
  return homeFor(role) === `/${area}`;
}

/** Relative path inside this user's area. Anything else uses their home. */
export function destination(role: Role, next: string): string {
  const home = homeFor(role);
  if (!isSafePath(next)) return home;
  if (next === home || next.startsWith(`${home}/`)) return next;
  if (role === "customer" && customerMayReturn(next)) return next;
  return home;
}

function isSafePath(next: string): boolean {
  return (
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes("\\") &&
    !next.includes("://")
  );
}

function customerMayReturn(next: string): boolean {
  const path = next.split("?")[0] ?? "";
  return path === "/search" || path.startsWith("/vehicles/");
}

export function readAccessToken(
  token: string,
  secret: string,
  now = Date.now(),
): AccessSession | null {
  if (secret.length < 32) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) return null;
  const expected = createHmac("sha256", secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const actual = base64url(signaturePart);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return null;
  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(base64url(headerPart).toString("utf8"));
    payload = JSON.parse(base64url(payloadPart).toString("utf8"));
  } catch {
    return null;
  }
  if (!isRecord(header) || header.alg !== "HS256") return null;
  if (!isRecord(payload)) return null;
  if (payload.iss !== ISSUER) return null;
  const audience = payload.aud;
  const audiences = Array.isArray(audience) ? audience : [audience];
  if (!audiences.includes(AUDIENCE)) return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= now) return null;
  if (typeof payload.sub !== "string" || payload.sub.length === 0) return null;
  const role = roleSchema.safeParse(payload.role);
  if (!role.success || typeof payload.phone !== "string") return null;
  return { userId: payload.sub, role: role.data, phone: payload.phone };
}

let cachedSecret: string | undefined;

export function accessSecret(): string {
  if (cachedSecret !== undefined) return cachedSecret;
  const fromEnv = process.env.AUTH_ACCESS_SECRET;
  if (fromEnv && fromEnv.length >= 32) {
    cachedSecret = fromEnv;
    return cachedSecret;
  }
  cachedSecret = secretFromRootEnv();
  return cachedSecret;
}

function secretFromRootEnv(): string {
  try {
    const text = readFileSync(resolve(process.cwd(), "../../.env"), "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("AUTH_ACCESS_SECRET=")) continue;
      return trimmed
        .slice("AUTH_ACCESS_SECRET=".length)
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  } catch {
    return "";
  }
  return "";
}

function base64url(value: string): Buffer {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function destinationCheck(): void {
  assert.equal(
    destination("customer", "/vehicles/abc?pickup=1"),
    "/vehicles/abc?pickup=1",
  );
  assert.equal(destination("customer", "/search?pickup=1"), "/search?pickup=1");
  assert.equal(destination("customer", "/account/bookings/1"), "/account/bookings/1");
  assert.equal(destination("customer", "https://evil.example"), "/account");
  assert.equal(destination("customer", "//evil.example"), "/account");
  assert.equal(destination("partner", "/vehicles/abc"), "/partner");
}

if (process.argv[1]?.endsWith("access.ts")) destinationCheck();
