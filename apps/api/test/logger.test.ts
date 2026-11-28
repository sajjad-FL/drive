import { Writable } from "node:stream";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createLogger, requestLogger } from "../src/http/logger.js";

const phone = "+919876543210";
const otp = "123456";
const refreshToken = "refresh-token-value";
const cookieToken = "cookie-token-value";
const headerToken = "header-token-value";
const queryToken = "query-token-value";
const photoKey = "private/licence-object-key";

describe("request logger", () => {
  it("leaves out phone, OTP, tokens, document keys, and request bodies", async () => {
    const captured = capture();
    const logger = createLogger("info", captured.stream);
    logger.info(
      {
        phone,
        otp,
        refreshToken,
        photoKey,
        nested: { code: otp, token: headerToken },
        body: { phone, code: otp, photoKey },
        url: `https://example.r2.cloudflarestorage.com/${photoKey}?X-Amz-Signature=signed-url-secret`,
      },
      `otp for ${phone}`,
    );

    const app = express();
    app.use(express.json());
    app.use(requestLogger(logger));
    app.post("/auth/otp/verify", (_req, res) => {
      res.appendHeader(
        "set-cookie",
        `dk_refresh=${cookieToken}; HttpOnly; Secure; SameSite=None; Path=/auth`,
      );
      res.json({ ok: true });
    });

    const response = await request(app)
      .post(`/auth/otp/verify?token=${queryToken}`)
      .set("Cookie", `dk_refresh=${cookieToken}`)
      .set("Authorization", `Bearer ${headerToken}`)
      .send({ phone, code: otp, photoKey });
    expect(response.status).toBe(200);
    await flush(logger);

    const log = captured.read();
    for (const secret of [
      phone,
      otp,
      refreshToken,
      cookieToken,
      headerToken,
      queryToken,
      photoKey,
      "signed-url-secret",
    ]) {
      expect(log).not.toContain(secret);
    }
    expect(log).toContain("/auth/otp/verify");
    expect(log).toContain("request completed");
    expect(log).not.toContain("req.body");
  });
});

function capture() {
  let text = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      text += chunk.toString();
      callback();
    },
  });
  return { stream, read: () => text };
}

function flush(logger: ReturnType<typeof createLogger>) {
  return new Promise<void>((resolve) => {
    logger.flush(() => resolve());
  });
}
