import { z } from "zod";

const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    PORT: z.coerce.number().int().min(1).max(65535),
    MONGODB_URI: z
      .string()
      .refine(
        (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
        "Expected a mongodb:// or mongodb+srv:// URI",
      ),
    CORS_ORIGINS: z.string().min(1),
    LOG_LEVEL: z.enum(LOG_LEVELS),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive(),
    RATE_LIMIT_MAX: z.coerce.number().int().positive(),
    AUTH_ACCESS_SECRET: z
      .string()
      .min(32, "AUTH_ACCESS_SECRET must be at least 32 characters"),
    AUTH_OTP_PEPPER: z.string().min(32, "AUTH_OTP_PEPPER must be at least 32 characters"),
    AUTH_REFRESH_PEPPER: z
      .string()
      .min(32, "AUTH_REFRESH_PEPPER must be at least 32 characters"),
    AUTH_ENCRYPTION_KEY: z
      .string()
      .refine(is32ByteBase64, "AUTH_ENCRYPTION_KEY must be 32 bytes, base64-encoded"),
    OTP_TTL_MS: z.coerce.number().int().positive(),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive(),
    OTP_MAX_SENDS: z.coerce.number().int().positive(),
    OTP_RESEND_INTERVAL_MS: z.coerce.number().int().positive(),
    OTP_SEND_WINDOW_MS: z.coerce.number().int().positive(),
    OTP_IP_LIMIT: z.coerce.number().int().positive(),
    AUTH_ACCESS_TTL_SECONDS: z.coerce.number().int().positive(),
    AUTH_REFRESH_TTL_SECONDS: z.coerce.number().int().positive(),
    AUTH_MFA_TTL_SECONDS: z.coerce.number().int().positive(),
    R2_ENDPOINT: z
      .string()
      .refine(
        isR2Endpoint,
        "R2_ENDPOINT must be the account r2.cloudflarestorage.com S3 endpoint",
      ),
    R2_ACCESS_KEY_ID: z.string().min(8),
    R2_SECRET_ACCESS_KEY: z.string().min(8),
    R2_PRIVATE_BUCKET: z.string().trim().min(1).max(63),
    R2_PUBLIC_BUCKET: z.string().trim().min(1).max(63),
    PUBLIC_PHOTO_BASE_URL: z
      .string()
      .refine(
        isPublicPhotoOrigin,
        "PUBLIC_PHOTO_BASE_URL must be https and must not be the R2 S3 host",
      ),
    PRESIGN_TTL_SECONDS: z.coerce.number().int().positive(),
    MAX_UPLOAD_BYTES: z.coerce.number().int().positive(),
    // Razorpay may be left blank outside production. Payments are then off.
    RAZORPAY_KEY_ID: z.string(),
    RAZORPAY_KEY_SECRET: z.string(),
    RAZORPAY_WEBHOOK_SECRET: z.string(),
    // Fast2SMS WhatsApp Cloud API (optional outside production)
    FAST2SMS_API_KEY: z.string(),
    FAST2SMS_PHONE_NUMBER_ID: z.string(),
    FAST2SMS_MESSAGE_ID_OTP: z.string(),
    FAST2SMS_MESSAGE_ID_PAYMENT: z.string(),
    FAST2SMS_MESSAGE_ID_APPOINTMENT: z.string(),
    FAST2SMS_MESSAGE_ID_FEEDBACK: z.string(),
    FAST2SMS_MESSAGE_ID_PHYSIO_UPCOMING: z.string(),
    FAST2SMS_MESSAGE_ID_ADMIN_BOOKING: z.string(),
    FAST2SMS_MESSAGE_ID_MANAGER_ASSIGNED: z.string(),
    FAST2SMS_MANAGER_ASSIGNED_TEMPLATE_NAME: z.string(),
    FAST2SMS_MESSAGE_ID_RESCHEDULED: z.string(),
    ADMIN_WHATSAPP_PHONES: z.string(),
    // Development only: these phones always accept DEV_LOGIN_CODE as the SMS
    // code and, for an admin, as the authenticator code.
    DEV_LOGIN_PHONES: z.string(),
    DEV_LOGIN_CODE: z.string().regex(/^\d{6}$/, "DEV_LOGIN_CODE must be 6 digits"),
  })
  .superRefine((env, ctx) => {
    const devPhones = splitOrigins(env.DEV_LOGIN_PHONES);
    if (devPhones.length > 0 && env.NODE_ENV === "production") {
      ctx.addIssue({
        code: "custom",
        path: ["DEV_LOGIN_PHONES"],
        message: "DEV_LOGIN_PHONES must be empty in production",
      });
    }
    for (const phone of devPhones) {
      if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
        ctx.addIssue({
          code: "custom",
          path: ["DEV_LOGIN_PHONES"],
          message: `Phone must be E.164, like +919876543210: ${phone}`,
        });
      }
    }
    const razorpay = [
      "RAZORPAY_KEY_ID",
      "RAZORPAY_KEY_SECRET",
      "RAZORPAY_WEBHOOK_SECRET",
    ] as const;
    const anySet = razorpay.some((key) => env[key] !== "");
    if (env.NODE_ENV === "production" || anySet) {
      for (const key of razorpay) {
        if (env[key].length < 8) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `${key} must be at least 8 characters`,
          });
        }
      }
    }
    const origins = splitOrigins(env.CORS_ORIGINS);
    if (origins.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "At least one origin is required",
      });
      return;
    }
    for (const origin of origins) {
      if (!isHttpOrigin(origin)) {
        ctx.addIssue({
          code: "custom",
          path: ["CORS_ORIGINS"],
          message: `Origin must be an http(s) URL: ${origin}`,
        });
      }
    }
  })
  .transform((env) => ({
    ...env,
    corsOrigins: splitOrigins(env.CORS_ORIGINS),
    paymentsEnabled: env.RAZORPAY_KEY_ID !== "",
    devLoginPhones:
      env.NODE_ENV === "production" ? [] : splitOrigins(env.DEV_LOGIN_PHONES),
  }));

export type Env = z.infer<typeof envSchema>;

const DEFAULTS = {
  NODE_ENV: "development",
  PORT: "4000",
  CORS_ORIGINS: "http://localhost:3000,http://localhost:8081",
  LOG_LEVEL: "info",
  RATE_LIMIT_WINDOW_MS: "900000",
  RATE_LIMIT_MAX: "100",
  OTP_TTL_MS: "300000",
  OTP_MAX_ATTEMPTS: "5",
  OTP_MAX_SENDS: "3",
  OTP_RESEND_INTERVAL_MS: "60000",
  OTP_SEND_WINDOW_MS: "900000",
  OTP_IP_LIMIT: "20",
  AUTH_ACCESS_TTL_SECONDS: "900",
  AUTH_REFRESH_TTL_SECONDS: "2592000",
  AUTH_MFA_TTL_SECONDS: "300",
  PRESIGN_TTL_SECONDS: "300",
  MAX_UPLOAD_BYTES: "10485760",
} as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse({
    NODE_ENV: blankToDefault(source.NODE_ENV, DEFAULTS.NODE_ENV),
    PORT: blankToDefault(source.PORT, DEFAULTS.PORT),
    MONGODB_URI: source.MONGODB_URI,
    CORS_ORIGINS: blankToDefault(source.CORS_ORIGINS, DEFAULTS.CORS_ORIGINS),
    LOG_LEVEL: blankToDefault(source.LOG_LEVEL, DEFAULTS.LOG_LEVEL),
    RATE_LIMIT_WINDOW_MS: blankToDefault(
      source.RATE_LIMIT_WINDOW_MS,
      DEFAULTS.RATE_LIMIT_WINDOW_MS,
    ),
    RATE_LIMIT_MAX: blankToDefault(source.RATE_LIMIT_MAX, DEFAULTS.RATE_LIMIT_MAX),
    AUTH_ACCESS_SECRET: source.AUTH_ACCESS_SECRET,
    AUTH_OTP_PEPPER: source.AUTH_OTP_PEPPER,
    AUTH_REFRESH_PEPPER: source.AUTH_REFRESH_PEPPER,
    AUTH_ENCRYPTION_KEY: source.AUTH_ENCRYPTION_KEY,
    OTP_TTL_MS: blankToDefault(source.OTP_TTL_MS, DEFAULTS.OTP_TTL_MS),
    OTP_MAX_ATTEMPTS: blankToDefault(source.OTP_MAX_ATTEMPTS, DEFAULTS.OTP_MAX_ATTEMPTS),
    OTP_MAX_SENDS: blankToDefault(source.OTP_MAX_SENDS, DEFAULTS.OTP_MAX_SENDS),
    OTP_RESEND_INTERVAL_MS: blankToDefault(
      source.OTP_RESEND_INTERVAL_MS,
      DEFAULTS.OTP_RESEND_INTERVAL_MS,
    ),
    OTP_SEND_WINDOW_MS: blankToDefault(
      source.OTP_SEND_WINDOW_MS,
      DEFAULTS.OTP_SEND_WINDOW_MS,
    ),
    OTP_IP_LIMIT: blankToDefault(source.OTP_IP_LIMIT, DEFAULTS.OTP_IP_LIMIT),
    AUTH_ACCESS_TTL_SECONDS: blankToDefault(
      source.AUTH_ACCESS_TTL_SECONDS,
      DEFAULTS.AUTH_ACCESS_TTL_SECONDS,
    ),
    AUTH_REFRESH_TTL_SECONDS: blankToDefault(
      source.AUTH_REFRESH_TTL_SECONDS,
      DEFAULTS.AUTH_REFRESH_TTL_SECONDS,
    ),
    AUTH_MFA_TTL_SECONDS: blankToDefault(
      source.AUTH_MFA_TTL_SECONDS,
      DEFAULTS.AUTH_MFA_TTL_SECONDS,
    ),
    R2_ENDPOINT: source.R2_ENDPOINT,
    R2_ACCESS_KEY_ID: source.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: source.R2_SECRET_ACCESS_KEY,
    R2_PRIVATE_BUCKET: source.R2_PRIVATE_BUCKET,
    R2_PUBLIC_BUCKET: source.R2_PUBLIC_BUCKET,
    PUBLIC_PHOTO_BASE_URL: source.PUBLIC_PHOTO_BASE_URL,
    PRESIGN_TTL_SECONDS: blankToDefault(
      source.PRESIGN_TTL_SECONDS,
      DEFAULTS.PRESIGN_TTL_SECONDS,
    ),
    MAX_UPLOAD_BYTES: blankToDefault(source.MAX_UPLOAD_BYTES, DEFAULTS.MAX_UPLOAD_BYTES),
    RAZORPAY_KEY_ID: (source.RAZORPAY_KEY_ID ?? "").trim(),
    RAZORPAY_KEY_SECRET: (source.RAZORPAY_KEY_SECRET ?? "").trim(),
    RAZORPAY_WEBHOOK_SECRET: (source.RAZORPAY_WEBHOOK_SECRET ?? "").trim(),
    FAST2SMS_API_KEY: (source.FAST2SMS_API_KEY ?? "").trim(),
    FAST2SMS_PHONE_NUMBER_ID: (source.FAST2SMS_PHONE_NUMBER_ID ?? "").trim(),
    FAST2SMS_MESSAGE_ID_OTP: (source.FAST2SMS_MESSAGE_ID_OTP ?? "").trim(),
    FAST2SMS_MESSAGE_ID_PAYMENT: (source.FAST2SMS_MESSAGE_ID_PAYMENT ?? "").trim(),
    FAST2SMS_MESSAGE_ID_APPOINTMENT: (source.FAST2SMS_MESSAGE_ID_APPOINTMENT ?? "").trim(),
    FAST2SMS_MESSAGE_ID_FEEDBACK: (source.FAST2SMS_MESSAGE_ID_FEEDBACK ?? "").trim(),
    FAST2SMS_MESSAGE_ID_PHYSIO_UPCOMING: (
      source.FAST2SMS_MESSAGE_ID_PHYSIO_UPCOMING ?? ""
    ).trim(),
    FAST2SMS_MESSAGE_ID_ADMIN_BOOKING: (
      source.FAST2SMS_MESSAGE_ID_ADMIN_BOOKING ?? ""
    ).trim(),
    FAST2SMS_MESSAGE_ID_MANAGER_ASSIGNED: (
      source.FAST2SMS_MESSAGE_ID_MANAGER_ASSIGNED ?? ""
    ).trim(),
    FAST2SMS_MANAGER_ASSIGNED_TEMPLATE_NAME: (
      source.FAST2SMS_MANAGER_ASSIGNED_TEMPLATE_NAME ?? ""
    ).trim(),
    FAST2SMS_MESSAGE_ID_RESCHEDULED: (source.FAST2SMS_MESSAGE_ID_RESCHEDULED ?? "").trim(),
    ADMIN_WHATSAPP_PHONES: (source.ADMIN_WHATSAPP_PHONES ?? "").trim(),
    DEV_LOGIN_PHONES: (source.DEV_LOGIN_PHONES ?? "").trim(),
    DEV_LOGIN_CODE: blankToDefault(source.DEV_LOGIN_CODE, "123456"),
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment:\n${details}`);
  }

  return parsed.data;
}

function blankToDefault(value: string | undefined, fallback: string): string {
  if (value === undefined || value.trim() === "") return fallback;
  return value;
}

function splitOrigins(value: string): string[] {
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function is32ByteBase64(value: string): boolean {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  return Buffer.from(value, "base64").length === 32;
}

function isR2Endpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" && url.hostname.endsWith(".r2.cloudflarestorage.com")
    );
  } catch {
    return false;
  }
}

function isPublicPhotoOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.hostname.endsWith(".r2.cloudflarestorage.com") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

function isHttpOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
