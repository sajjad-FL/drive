import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { testEnv } from "./env-fixture.js";

const valid = testEnv;

describe("loadEnv", () => {
  it("applies defaults and parses a MongoDB URI", () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("test");
    expect(env.corsOrigins).toEqual(["http://localhost:3000", "http://localhost:8081"]);
    expect(env.RATE_LIMIT_MAX).toBe(100);
    expect(env.OTP_TTL_MS).toBe(5 * 60 * 1000);
    expect(env.OTP_MAX_ATTEMPTS).toBe(5);
    expect(env.OTP_MAX_SENDS).toBe(3);
    expect(env.OTP_RESEND_INTERVAL_MS).toBe(60 * 1000);
    expect(env.AUTH_ACCESS_TTL_SECONDS).toBe(15 * 60);
    expect(env.AUTH_REFRESH_TTL_SECONDS).toBe(30 * 24 * 60 * 60);
    expect(env.AUTH_MFA_TTL_SECONDS).toBe(5 * 60);
    expect(env.PRESIGN_TTL_SECONDS).toBe(5 * 60);
    expect(env.MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
  });

  it("accepts an Atlas srv URI and custom origins", () => {
    const env = loadEnv({
      ...valid,
      MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/drivekhom",
      CORS_ORIGINS: "https://drivekhom.example",
      PORT: "4100",
    });
    expect(env.PORT).toBe(4100);
    expect(env.corsOrigins).toEqual(["https://drivekhom.example"]);
  });

  it("rejects a missing or non-mongo database URI", () => {
    expect(() => loadEnv({ ...valid, MONGODB_URI: undefined })).toThrow(/MONGODB_URI/);
    expect(() => loadEnv({ ...valid, MONGODB_URI: "postgres://localhost/db" })).toThrow(
      /mongodb/,
    );
  });

  it("rejects a short access secret and a short encryption key", () => {
    expect(() => loadEnv({ ...valid, AUTH_ACCESS_SECRET: "too-short" })).toThrow(
      /AUTH_ACCESS_SECRET/,
    );
    expect(() => loadEnv({ ...valid, AUTH_ENCRYPTION_KEY: "aaaa" })).toThrow(
      /AUTH_ENCRYPTION_KEY/,
    );
  });

  it("rejects a storage endpoint that is not the R2 S3 host", () => {
    expect(() =>
      loadEnv({ ...valid, R2_ENDPOINT: "https://photos.drivekhom.test" }),
    ).toThrow(/R2_ENDPOINT/);
    expect(() =>
      loadEnv({
        ...valid,
        PUBLIC_PHOTO_BASE_URL: "https://photos.example.r2.cloudflarestorage.com",
      }),
    ).toThrow(/PUBLIC_PHOTO_BASE_URL/);
    const dev = loadEnv({
      ...valid,
      PUBLIC_PHOTO_BASE_URL: "https://pub-example.r2.dev",
    });
    expect(dev.PUBLIC_PHOTO_BASE_URL).toBe("https://pub-example.r2.dev");
  });

  it("rejects an origin that is not http(s)", () => {
    expect(() => loadEnv({ ...valid, CORS_ORIGINS: "ftp://files.example" })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it("allows blank Razorpay keys outside production and turns payments off", () => {
    const blank = {
      ...valid,
      RAZORPAY_KEY_ID: "",
      RAZORPAY_KEY_SECRET: "",
      RAZORPAY_WEBHOOK_SECRET: "",
    };
    expect(loadEnv(valid).paymentsEnabled).toBe(true);
    expect(loadEnv(blank).paymentsEnabled).toBe(false);
    expect(loadEnv({ ...blank, NODE_ENV: "development" }).paymentsEnabled).toBe(false);
    expect(() => loadEnv({ ...blank, NODE_ENV: "production" })).toThrow(
      /RAZORPAY_KEY_ID/,
    );
    expect(() => loadEnv({ ...blank, RAZORPAY_KEY_ID: "rzp_test_drivekhom" })).toThrow(
      /RAZORPAY_WEBHOOK_SECRET/,
    );
  });
});
