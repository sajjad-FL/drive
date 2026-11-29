import type { Env } from "../config/env.js";
import type { AuthPolicy, AuthSecrets } from "./types.js";

export function authPolicy(env: Env): AuthPolicy {
  return {
    otpTtlMs: env.OTP_TTL_MS,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    maxSends: env.OTP_MAX_SENDS,
    resendIntervalMs: env.OTP_RESEND_INTERVAL_MS,
    sendWindowMs: env.OTP_SEND_WINDOW_MS,
    accessTtlSeconds: env.AUTH_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: env.AUTH_REFRESH_TTL_SECONDS,
    mfaTtlSeconds: env.AUTH_MFA_TTL_SECONDS,
    devLogin:
      env.devLoginPhones.length > 0
        ? { phones: new Set(env.devLoginPhones), code: env.DEV_LOGIN_CODE }
        : undefined,
  };
}

export function secretsFromEnv(env: Env): AuthSecrets {
  return {
    accessKey: secretBytes(env.AUTH_ACCESS_SECRET, "AUTH_ACCESS_SECRET"),
    otpPepper: env.AUTH_OTP_PEPPER,
    refreshPepper: env.AUTH_REFRESH_PEPPER,
    encryptionKey: Buffer.from(env.AUTH_ENCRYPTION_KEY, "base64"),
  };
}

function secretBytes(value: string, name: string): Uint8Array {
  const bytes = new TextEncoder().encode(value);
  if (bytes.byteLength < 32) {
    throw new Error(`${name} must be at least 32 bytes`);
  }
  return bytes;
}
