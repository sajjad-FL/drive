import { IncomingMessage, ServerResponse } from "node:http";
import { pino, type DestinationStream } from "pino";
import { pinoHttp } from "pino-http";
import type { Env } from "../config/env.js";

const SECRET_KEYS = new Set([
  "phone",
  "otp",
  "totp",
  "refreshtoken",
  "accesstoken",
  "mfatoken",
  "token",
  "authorization",
  "cookie",
  "set-cookie",
  "photokey",
  "photokeys",
  "damagekeys",
  "documentkey",
  "objectkey",
  "storagekey",
  "otpauthurl",
  "password",
  "secret",
  "rawbody",
  "headers",
  "query",
]);

export function createLogger(level: Env["LOG_LEVEL"], destination?: DestinationStream) {
  const options = {
    level,
    serializers: {
      req: requestForLog,
      res: responseForLog,
      err: errorForLog,
    },
    hooks: {
      logMethod(args: unknown[], method: (...values: unknown[]) => void) {
        method.apply(
          this,
          args.map((arg) => scrubValue(arg)),
        );
      },
    },
  };
  return destination ? pino(options, destination) : pino(options);
}

export function requestLogger(logger: ReturnType<typeof createLogger>) {
  return pinoHttp({
    logger,
    quietReqLogger: true,
    wrapSerializers: false,
    serializers: {
      req: requestForLog,
      res: responseForLog,
      err: errorForLog,
    },
  });
}

export function requestForLog(req: {
  id?: unknown;
  method?: unknown;
  url?: unknown;
  originalUrl?: unknown;
  path?: unknown;
}) {
  const candidate =
    typeof req.originalUrl === "string"
      ? req.originalUrl
      : typeof req.url === "string"
        ? req.url
        : typeof req.path === "string"
          ? req.path
          : "";
  return {
    id: typeof req.id === "string" || typeof req.id === "number" ? req.id : undefined,
    method: typeof req.method === "string" ? req.method : undefined,
    path: candidate.split("?")[0] ?? "",
  };
}

export function responseForLog(res: { statusCode?: unknown }) {
  return {
    statusCode: typeof res.statusCode === "number" ? res.statusCode : undefined,
  };
}

function errorForLog(err: unknown) {
  if (!(err instanceof Error)) return err;
  const status =
    "statusCode" in err && typeof err.statusCode === "number"
      ? err.statusCode
      : undefined;
  return {
    type: err.name,
    message: scrubString(err.message),
    stack: err.stack ? scrubString(err.stack) : undefined,
    ...(status === undefined ? {} : { statusCode: status }),
  };
}

function scrubValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string") return scrubString(value);
  if (typeof value !== "object" || value === null) return value;
  if (
    value instanceof Error ||
    value instanceof IncomingMessage ||
    value instanceof ServerResponse
  ) {
    return value;
  }
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, seen));
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const lower = key.toLowerCase();
    if (SECRET_KEYS.has(lower) || (lower === "code" && isOtp(child))) {
      out[key] = "[redacted]";
      continue;
    }
    if (lower === "body" && typeof child === "object" && child !== null) {
      out[key] = "[redacted]";
      continue;
    }
    if ((lower === "url" || lower === "originalurl") && typeof child === "string") {
      out[key] = scrubString(child.split("?")[0] ?? "");
      continue;
    }
    out[key] = scrubValue(child, seen);
  }
  return out;
}

function isOtp(value: unknown): boolean {
  return typeof value === "string" && /^\d{4,8}$/.test(value);
}

function scrubString(value: string): string {
  return value
    .replace(/\+[1-9]\d{7,14}/g, "[redacted]")
    .replace(/bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/dk_refresh=[^;\s]*/gi, "dk_refresh=[redacted]")
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "mongodb://[redacted]")
    .replace(/otpauth:\/\/\S+/gi, "otpauth://[redacted]")
    .replace(/https?:\/\/\S*\.r2\.cloudflarestorage\.com\S*/gi, "https://[redacted]")
    .replace(/X-Amz-[A-Za-z0-9-]+=[^&\s]*/g, "X-Amz-[redacted]");
}
