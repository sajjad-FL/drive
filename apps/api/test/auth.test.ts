import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { provisionAdmin } from "../src/auth/admin.js";
import {
  currentTotp,
  decryptSecret,
  encryptSecret,
  hashOtp,
  otpMatches,
} from "../src/auth/crypto.js";
import { MemoryAuthStores } from "../src/auth/memory.js";
import { authPolicy, secretsFromEnv } from "../src/auth/secrets.js";
import { AuthService } from "../src/auth/service.js";
import { Fast2SmsWhatsAppSender, smsSenderFor } from "../src/auth/sms.js";
import { createApp } from "../src/app.js";
import { memoryPushTokens } from "../src/routes/notifications.js";
import { loadEnv } from "../src/config/env.js";
import { errorHandler } from "../src/http/errors.js";
import { createGuards } from "../src/http/guards.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

class RecordingSms {
  sent: { phone: string; body: string }[] = [];

  async send(phone: string, body: string): Promise<void> {
    this.sent.push({ phone, body });
  }

  latestCode(): string {
    const body = this.sent.at(-1)?.body ?? "";
    const match = /\b(\d{6})\b/.exec(body);
    if (!match?.[1]) throw new Error("SMS did not include a code");
    return match[1];
  }
}

const env = loadEnv({
  ...testEnv,
  RATE_LIMIT_MAX: "1000",
  OTP_IP_LIMIT: "1000",
});
const policy = {
  ...authPolicy(env),
  maxAttempts: 2,
};
const secrets = secretsFromEnv(env);
const origin = "http://localhost:3000";
const clock = { now: new Date("2026-06-01T00:00:00.000Z") };
const sms = new RecordingSms();
const stores = new MemoryAuthStores();
const auth = new AuthService(stores, sms, policy, secrets, () => clock.now);
const stack = testCatalog(env);
const tokens = memoryPushTokens();
const app = createApp(
  env,
  auth,
  stack.catalog,
  stack.uploads,
  undefined,
  undefined,
  undefined,
  tokens,
);

describe("OTP secrets", () => {
  it("hashes the code with the pepper", async () => {
    const digest = await hashOtp("123456", secrets.otpPepper);
    expect(digest.hash).not.toContain("123456");
    expect(await otpMatches("123456", digest.salt, digest.hash, secrets.otpPepper)).toBe(
      true,
    );
    expect(await otpMatches("000000", digest.salt, digest.hash, secrets.otpPepper)).toBe(
      false,
    );
    expect(
      await otpMatches("123456", digest.salt, digest.hash, secrets.refreshPepper),
    ).toBe(false);
  });

  it("seals the authenticator secret so it can be decrypted", () => {
    const plain = Buffer.from("authenticator-secret");
    const sealed = encryptSecret(plain, secrets.encryptionKey);
    expect(sealed.ciphertext).not.toContain("authenticator-secret");
    expect(decryptSecret(sealed, secrets.encryptionKey).equals(plain)).toBe(true);
    expect(() =>
      decryptSecret(
        { ...sealed, ciphertext: Buffer.from("tampered-value").toString("base64") },
        secrets.encryptionKey,
      ),
    ).toThrow();
  });
});

describe("phone login", () => {
  beforeEach(() => {
    clock.now = new Date("2026-06-01T00:00:00.000Z");
    sms.sent = [];
    stores.clear();
  });

  it("keeps the code out of the response and stores only a hash", async () => {
    const phone = "+919100000101";
    const response = await request(app).post("/auth/otp/request").send({ phone });
    expect(response.status).toBe(200);
    expect(response.body.expiresIn).toBe(policy.otpTtlMs / 1000);
    const code = sms.latestCode();
    expect(JSON.stringify(response.body)).not.toContain(code);
    const challenge = await stores.otp.latest(phone);
    expect(challenge?.codeHash.includes(code)).toBe(false);
    expect(challenge?.expiresAt.getTime()).toBe(clock.now.getTime() + policy.otpTtlMs);
  });

  it("rejects a code after it expires", async () => {
    const phone = "+919100000102";
    const code = await sendCode(phone);
    clock.now = new Date(clock.now.getTime() + policy.otpTtlMs);
    const response = await request(app)
      .post("/auth/otp/verify")
      .send({ phone, code, client: "mobile" });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Invalid code" });
  });

  it("stops checking a code after the attempt limit", async () => {
    const phone = "+919100000103";
    const code = await sendCode(phone);
    const first = await verify(phone, "000000");
    const second = await verify(phone, "000001");
    const third = await verify(phone, code);
    expect(first.status).toBe(401);
    expect(first.body).toEqual({ error: "Invalid code" });
    expect(second.body).toEqual({ error: "Too many attempts" });
    expect(third.body).toEqual({ error: "Too many attempts" });
  });

  it("limits verify calls from one address", async () => {
    const limitedEnv = loadEnv({ ...testEnv, OTP_IP_LIMIT: "1", RATE_LIMIT_MAX: "1000" });
    const limitedSms = new RecordingSms();
    const limited = new AuthService(
      new MemoryAuthStores(),
      limitedSms,
      authPolicy(limitedEnv),
      secretsFromEnv(limitedEnv),
      () => clock.now,
    );
    const limitedApp = createApp(limitedEnv, limited, stack.catalog, stack.uploads);
    const phone = "+919100000191";
    const sent = await request(limitedApp).post("/auth/otp/request").send({ phone });
    expect(sent.status).toBe(200);
    const blocked = await request(limitedApp)
      .post("/auth/otp/verify")
      .send({ phone, code: "000000", client: "mobile" });
    expect(blocked.status).toBe(429);
  });

  it("issues one session when two verifies consume the same code", async () => {
    const phone = "+919100000190";
    const code = await sendCode(phone);
    const results = await Promise.allSettled([
      auth.verifyOtp(phone, code),
      auth.verifyOtp(phone, code),
    ]);
    const sessions = results.filter(
      (row) => row.status === "fulfilled" && row.value.kind === "session",
    );
    expect(sessions).toHaveLength(1);
  });

  it("waits between sends and caps them inside the window", async () => {
    const phone = "+919100000104";
    await sendCode(phone);
    const early = await request(app).post("/auth/otp/request").send({ phone });
    expect(early.status).toBe(429);

    clock.now = new Date(clock.now.getTime() + policy.resendIntervalMs);
    await sendCode(phone);
    clock.now = new Date(clock.now.getTime() + policy.resendIntervalMs);
    await sendCode(phone);
    clock.now = new Date(clock.now.getTime() + policy.resendIntervalMs);
    const blocked = await request(app).post("/auth/otp/request").send({ phone });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/Too many codes/);
  });

  it("creates a customer and ignores a requested role", async () => {
    const phone = "+919100000105";
    const code = await sendCode(phone);
    const response = await request(app)
      .post("/auth/otp/verify")
      .send({ phone, code, client: "mobile", role: "admin" });
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      phone,
      name: "Customer",
      role: "customer",
    });
    expect(response.body.refreshToken).toEqual(expect.any(String));
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("signs an existing partner in as that partner", async () => {
    const phone = "+919100000106";
    stores.users.add({
      id: "partner-rama",
      phone,
      name: "Rama",
      role: "partner",
      status: "active",
    });
    const session = await loginMobile(phone);
    expect(session.user).toMatchObject({ role: "partner", name: "Rama" });
  });

  it("rejects a suspended account", async () => {
    const phone = "+919100000107";
    stores.users.add({
      id: "suspended-1",
      phone,
      name: "Mina",
      role: "customer",
      status: "suspended",
    });
    const code = await sendCode(phone);
    const response = await verify(phone, code);
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "This account is suspended" });
  });

  it("asks an admin for an authenticator code before opening a session", async () => {
    const phone = "+919100000108";
    const created = await provisionAdmin(
      { phone, name: "Ada Admin" },
      stores.users,
      stores.factors,
      secrets.encryptionKey,
    );
    expect(created.otpauthUrl.startsWith("otpauth://totp/")).toBe(true);
    await expect(
      provisionAdmin(
        { phone, name: "Ada Admin" },
        stores.users,
        stores.factors,
        secrets.encryptionKey,
      ),
    ).rejects.toThrow(/already uses/);

    const code = await sendCode(phone);
    const pending = await verify(phone, code);
    expect(pending.status).toBe(200);
    expect(pending.body.secondFactorRequired).toBe(true);
    expect(pending.body.accessToken).toBeUndefined();
    await expect(auth.authenticate(String(pending.body.mfaToken))).rejects.toMatchObject({
      statusCode: 401,
    });

    const totp = await adminCode(phone);
    const session = await request(app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: totp,
      client: "mobile",
    });
    expect(session.status).toBe(200);
    expect(session.body.user.role).toBe("admin");

    const reused = await request(app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: totp,
      client: "mobile",
    });
    expect(reused.status).toBe(401);
  });

  it("locks the authenticator step after too many wrong codes", async () => {
    const phone = "+919100000109";
    await provisionAdmin(
      { phone, name: "Bea Admin" },
      stores.users,
      stores.factors,
      secrets.encryptionKey,
    );
    const code = await sendCode(phone);
    const pending = await verify(phone, code);
    const wrong = await request(app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: "000000",
      client: "mobile",
    });
    const locked = await request(app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: "000001",
      client: "mobile",
    });
    const after = await request(app)
      .post("/auth/totp")
      .send({
        mfaToken: pending.body.mfaToken,
        code: await adminCode(phone),
        client: "mobile",
      });
    expect(wrong.status).toBe(401);
    expect(locked.body).toEqual({ error: "Too many attempts" });
    expect(after.body).toEqual({ error: "Too many attempts" });
  });

  it("rotates refresh tokens and revokes the family when an old token is reused", async () => {
    const phone = "+919100000110";
    const first = await loginMobile(phone);
    const rotated = await request(app)
      .post("/auth/refresh")
      .send({ client: "mobile", refreshToken: first.refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(first.refreshToken);

    const reuse = await request(app)
      .post("/auth/refresh")
      .send({ client: "mobile", refreshToken: first.refreshToken });
    const orphan = await request(app)
      .post("/auth/refresh")
      .send({ client: "mobile", refreshToken: rotated.body.refreshToken });
    expect(reuse.status).toBe(401);
    expect(orphan.status).toBe(401);
  });

  it("puts the web refresh token in an httpOnly cookie", async () => {
    const phone = "+919100000111";
    const code = await sendCode(phone);
    const login = await request(app)
      .post("/auth/otp/verify")
      .send({ phone, code, client: "web" });
    const cookie = cookiePair(login);
    expect(cookieHeader(login)).toMatch(/HttpOnly/i);
    expect(cookieHeader(login)).toMatch(/Secure/i);
    expect(cookieHeader(login)).toMatch(/SameSite=None/i);
    expect(cookieHeader(login)).toMatch(/Path=\/auth/);
    expect(login.body.refreshToken).toBeUndefined();

    const missingOrigin = await request(app)
      .post("/auth/refresh")
      .set("Cookie", cookie)
      .send({ client: "web" });
    expect(missingOrigin.status).toBe(403);

    const refreshed = await request(app)
      .post("/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ client: "web" });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.refreshToken).toBeUndefined();
    expect(cookieHeader(refreshed)).toMatch(/HttpOnly/i);

    const stale = await request(app)
      .post("/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ client: "web" });
    expect(stale.status).toBe(401);
  });

  it("logs out and drops the access token when it expires", async () => {
    const phone = "+919100000112";
    const code = await sendCode(phone);
    const login = await request(app)
      .post("/auth/otp/verify")
      .send({ phone, code, client: "web" });
    const cookie = cookiePair(login);
    const loggedOut = await request(app)
      .post("/auth/logout")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ client: "web" });
    expect(loggedOut.status).toBe(204);
    expect(cookieHeader(loggedOut)).toMatch(/Max-Age=0/);

    const again = await request(app)
      .post("/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ client: "web" });
    expect(again.status).toBe(401);

    const mobile = await loginMobile("+919100000113");
    clock.now = new Date(clock.now.getTime() + policy.accessTtlSeconds * 1000);
    await expect(auth.authenticate(mobile.accessToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("clears the push token on logout only when it matches this device", async () => {
    const phone = "+919100000180";
    const first = await verify(phone, await sendCode(phone));
    const userId = first.body.user.id as string;
    await tokens.save(userId, "ExponentPushToken[other]");
    const kept = await request(app).post("/auth/logout").send({
      client: "mobile",
      refreshToken: first.body.refreshToken,
      pushToken: "ExponentPushToken[this]",
    });
    expect(kept.status).toBe(204);
    expect(tokens.read(userId)).toBe("ExponentPushToken[other]");

    clock.now = new Date(clock.now.getTime() + 120_000);
    const second = await verify(phone, await sendCode(phone));
    await tokens.save(userId, "ExponentPushToken[this]");
    const cleared = await request(app).post("/auth/logout").send({
      client: "mobile",
      refreshToken: second.body.refreshToken,
      pushToken: "ExponentPushToken[this]",
    });
    expect(cleared.status).toBe(204);
    expect(tokens.read(userId)).toBeUndefined();
  });

  it("requires the owner, and does not treat admin as the owner", async () => {
    const customer = await loginMobile("+919100000114");
    const other = await loginMobile("+919100000115");
    await provisionAdmin(
      { phone: "+919100000116", name: "Cara Admin" },
      stores.users,
      stores.factors,
      secrets.encryptionKey,
    );
    const smsCode = await sendCode("+919100000116");
    const pending = await verify("+919100000116", smsCode);
    const admin = await request(app)
      .post("/auth/totp")
      .send({
        mfaToken: pending.body.mfaToken,
        code: await adminCode("+919100000116"),
        client: "mobile",
      });
    const guards = protectedApp();

    const own = await request(guards)
      .get(`/records/${customer.user.id}`)
      .set("Authorization", `Bearer ${customer.accessToken}`);
    const cross = await request(guards)
      .get(`/records/${other.user.id}`)
      .set("Authorization", `Bearer ${customer.accessToken}`);
    const adminCross = await request(guards)
      .get(`/records/${customer.user.id}`)
      .set("Authorization", `Bearer ${admin.body.accessToken}`);
    const adminOwn = await request(guards)
      .get(`/records/${admin.body.user.id}`)
      .set("Authorization", `Bearer ${admin.body.accessToken}`);
    const customerAdmin = await request(guards)
      .get("/admin-only")
      .set("Authorization", `Bearer ${customer.accessToken}`);
    const adminRoute = await request(guards)
      .get("/admin-only")
      .set("Authorization", `Bearer ${admin.body.accessToken}`);
    const anonymous = await request(guards).get(`/records/${customer.user.id}`);

    expect(own.status).toBe(200);
    expect(cross.status).toBe(403);
    expect(adminCross.status).toBe(403);
    expect(adminOwn.status).toBe(200);
    expect(customerAdmin.status).toBe(403);
    expect(adminRoute.status).toBe(200);
    expect(anonymous.status).toBe(401);
  });

  it("does not upgrade an existing customer into an admin", async () => {
    const phone = "+919100000117";
    stores.users.add({
      id: "customer-117",
      phone,
      name: "Nila",
      role: "customer",
      status: "active",
    });
    await expect(
      provisionAdmin(
        { phone, name: "Nila" },
        stores.users,
        stores.factors,
        secrets.encryptionKey,
      ),
    ).rejects.toThrow(/already uses/);
    const account = await stores.users.findByPhone(phone);
    expect(account?.role).toBe("customer");
  });
});

describe("password login", () => {
  beforeEach(() => {
    clock.now = new Date("2026-06-01T00:00:00.000Z");
    sms.sent = [];
    stores.clear();
  });

  const startSignUp = (phone: string) =>
    request(app).post("/auth/signup/start").send({ phone });
  const finishSignUp = (phone: string, code: string, password = "ride-safe-42", name = "Asha Das") =>
    request(app).post("/auth/signup").send({ name, phone, password, code, client: "mobile" });
  /** Both steps: the code goes out by SMS, then the account is made with it. */
  const signUp = async (phone: string, password = "ride-safe-42", name = "Asha Das") => {
    const started = await startSignUp(phone);
    if (started.status !== 200) return started;
    return finishSignUp(phone, sms.latestCode(), password, name);
  };
  const signIn = (phone: string, password: string, totp?: string) =>
    request(app).post("/auth/password").send({ phone, password, client: "mobile", totp });

  it("creates a named customer and stores only a hash of the password", async () => {
    const phone = "+919100000201";
    const created = await signUp(phone);
    expect(created.status).toBe(200);
    expect(created.body.user).toMatchObject({ phone, name: "Asha Das", role: "customer" });
    expect(sms.sent).toHaveLength(1);
    const account = await stores.users.findByPhone(phone);
    const secret = await stores.users.passwordOf(account!.id);
    expect(secret?.hash).toBeTruthy();
    expect(JSON.stringify(secret)).not.toContain("ride-safe-42");

    clock.now = new Date(clock.now.getTime() + 61_000);
    const again = await startSignUp(phone);
    expect(again.status).toBe(409);
    expect(sms.sent).toHaveLength(1);
    expect((await stores.users.findByPhone(phone))?.name).toBe("Asha Das");
  });

  it("makes no account until the texted code is right", async () => {
    const phone = "+919100000206";
    expect((await startSignUp(phone)).status).toBe(200);
    const code = sms.latestCode();
    expect(await stores.users.findByPhone(phone)).toBeNull();

    const wrong = await finishSignUp(phone, code === "000000" ? "111111" : "000000");
    expect(wrong.status).toBe(401);
    expect(await stores.users.findByPhone(phone)).toBeNull();

    expect((await finishSignUp(phone, code)).status).toBe(200);
    // The code is used up: it can't make a second account or be replayed.
    expect((await finishSignUp(phone, code)).status).toBe(409);
  });

  it("refuses sign-up without a code", async () => {
    const response = await request(app)
      .post("/auth/signup")
      .send({ name: "Asha Das", phone: "+919100000207", password: "ride-safe-42", client: "mobile" });
    expect(response.status).toBe(400);
  });

  it("rejects short passwords and missing names", async () => {
    await startSignUp("+919100000202");
    const code = sms.latestCode();
    expect((await finishSignUp("+919100000202", code, "short")).status).toBe(400);
    expect((await finishSignUp("+919100000202", code, "long-enough-1", " ")).status).toBe(400);
  });

  it("signs in with the right password and gives one message for every failure", async () => {
    const phone = "+919100000203";
    await signUp(phone);
    const good = await signIn(phone, "ride-safe-42");
    expect(good.status).toBe(200);
    expect(good.body.user.name).toBe("Asha Das");

    const wrong = await signIn(phone, "ride-safe-43");
    const unknown = await signIn("+919100000299", "ride-safe-42");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it("refuses password sign-in for a phone that never set a password", async () => {
    const phone = "+919100000204";
    await verify(phone, await sendCode(phone));
    expect((await signIn(phone, "anything-at-all")).status).toBe(401);
  });

  it("resets the password with a texted code and ends old sessions", async () => {
    const phone = "+919100000205";
    const first = await signUp(phone);
    clock.now = new Date(clock.now.getTime() + 61_000);
    const code = await sendCode(phone);
    const reset = await request(app).post("/auth/password/reset").send({
      phone,
      code,
      password: "brand-new-pass",
      client: "mobile",
    });
    expect(reset.status).toBe(200);
    expect(reset.body.user.name).toBe("Asha Das");

    const old = await request(app)
      .post("/auth/refresh")
      .send({ client: "mobile", refreshToken: first.body.refreshToken });
    expect(old.status).toBe(401);
    expect((await signIn(phone, "ride-safe-42")).status).toBe(401);
    expect((await signIn(phone, "brand-new-pass")).status).toBe(200);

    const reused = await request(app).post("/auth/password/reset").send({
      phone,
      code,
      password: "third-pass-99",
      client: "mobile",
    });
    expect(reused.status).toBe(401);
  });

  it("does not reset a phone with no account", async () => {
    const phone = "+919100000206";
    const code = await sendCode(phone);
    const reset = await request(app).post("/auth/password/reset").send({
      phone,
      code,
      password: "brand-new-pass",
      client: "mobile",
    });
    expect(reset.status).toBe(404);
    expect(await stores.users.findByPhone(phone)).toBeNull();
  });

  it("still asks an admin for the authenticator code after the password", async () => {
    const phone = "+919100000207";
    await provisionAdmin(
      { phone, name: "Ada Admin" },
      stores.users,
      stores.factors,
      secrets.encryptionKey,
    );
    const code = await sendCode(phone);
    const reset = await request(app).post("/auth/password/reset").send({
      phone,
      code,
      password: "admin-pass-123",
      client: "mobile",
    });
    expect(reset.body.secondFactorRequired).toBe(true);
    expect(reset.body.accessToken).toBeUndefined();

    const pending = await signIn(phone, "admin-pass-123");
    expect(pending.status).toBe(200);
    expect(pending.body.secondFactorRequired).toBe(true);
    expect(pending.body.accessToken).toBeUndefined();
    const session = await request(app).post("/auth/totp").send({
      mfaToken: pending.body.mfaToken,
      code: await adminCode(phone),
      client: "mobile",
    });
    expect(session.status).toBe(200);
    expect(session.body.user.role).toBe("admin");
  });
});

describe("SMS sender", () => {
  it("prints the code in development and refuses to send in production", async () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await smsSenderFor("development").send(
      "+919100000199",
      "Your Dwijo code is 654321.",
    );
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("654321"));
    spy.mockRestore();

    await expect(
      smsSenderFor("production").send("+919100000199", "Your Dwijo code is 654321."),
    ).rejects.toMatchObject({ statusCode: 503 });
  });

  it("uses Fast2SMS WhatsApp in production when configured and sends the 6-digit OTP", async () => {
    const sender = smsSenderFor({
      NODE_ENV: "production",
      FAST2SMS_API_KEY: "test-api-key",
      FAST2SMS_PHONE_NUMBER_ID: "1274348429090137",
      FAST2SMS_MESSAGE_ID_OTP: "26913",
      FAST2SMS_MESSAGE_ID_APPOINTMENT: "26916",
    });
    expect(sender).toBeInstanceOf(Fast2SmsWhatsAppSender);

    const calls: Array<{ url: string; auth: string | null }> = [];
    const mockFetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url: String(input), auth: headers.get("Authorization") });
      return new Response(JSON.stringify({ status: true, message: "sent" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const customSender = new Fast2SmsWhatsAppSender(
      {
        apiKey: "test-api-key",
        phoneNumberId: "1274348429090137",
        otpMessageId: "26913",
      },
      mockFetch,
    );
    await customSender.send("+919876543210", "Your Dwijo code is 654321. It expires in 5 minutes.");

    expect(calls).toHaveLength(1);
    const parsed = new URL(calls[0]!.url);
    expect(parsed.origin + parsed.pathname).toBe("https://www.fast2sms.com/dev/whatsapp");
    expect(parsed.searchParams.get("message_id")).toBe("26913");
    expect(parsed.searchParams.get("phone_number_id")).toBe("1274348429090137");
    expect(parsed.searchParams.get("numbers")).toBe("9876543210");
    expect(parsed.searchParams.get("variables_values")).toBe("654321");
    expect(calls[0]!.auth).toBe("test-api-key");
  });
});

async function sendCode(phone: string): Promise<string> {
  const response = await request(app).post("/auth/otp/request").send({ phone });
  expect(response.status).toBe(200);
  return sms.latestCode();
}

function verify(phone: string, code: string) {
  return request(app).post("/auth/otp/verify").send({ phone, code, client: "mobile" });
}

async function loginMobile(phone: string) {
  const code = await sendCode(phone);
  const response = await verify(phone, code);
  expect(response.status).toBe(200);
  return response.body as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; role: string; name: string };
  };
}

async function adminCode(phone: string): Promise<string> {
  const account = await stores.users.findByPhone(phone);
  if (!account) throw new Error("admin missing");
  const factor = await stores.factors.findByUserId(account.id);
  if (!factor) throw new Error("factor missing");
  return currentTotp(decryptSecret(factor, secrets.encryptionKey), clock.now);
}

function cookieHeader(response: request.Response): string {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) throw new Error("missing set-cookie");
  return value;
}

function cookiePair(response: request.Response): string {
  return cookieHeader(response).split(";")[0] ?? "";
}

function protectedApp() {
  const tiny = express();
  tiny.use((req, _res, next) => {
    (req as unknown as { log: { error: () => void } }).log = { error() {} };
    next();
  });
  const guards = createGuards(auth);
  tiny.get(
    "/records/:ownerId",
    guards.requireAuth,
    guards.requireOwnership((req) => {
      const ownerId = req.params.ownerId;
      return typeof ownerId === "string" ? ownerId : "";
    }),
    (_req, res) => {
      res.json({ ok: true });
    },
  );
  tiny.get(
    "/admin-only",
    guards.requireAuth,
    guards.requireRole("admin"),
    (_req, res) => {
      res.json({ ok: true });
    },
  );
  tiny.use(errorHandler(env));
  return tiny;
}

describe("development login code", () => {
  const devEnv = loadEnv({
    ...testEnv,
    DEV_LOGIN_PHONES: "+919000000001,+919000000002",
    DEV_LOGIN_CODE: "123456",
  });
  const devSms = new RecordingSms();
  const devStores = new MemoryAuthStores();
  const devAuth = new AuthService(
    devStores,
    devSms,
    authPolicy(devEnv),
    secretsFromEnv(devEnv),
  );

  it("sends the fixed code to a listed phone and a random one to others", async () => {
    await devAuth.requestOtp("+919000000001");
    expect(devSms.latestCode()).toBe("123456");
    const result = await devAuth.verifyOtp("+919000000001", "123456");
    expect(result.kind).toBe("session");
    await devAuth.requestOtp("+919811111111");
    expect(devSms.sent.at(-1)?.body).toMatch(/\b\d{6}\b/);
    await expect(devAuth.verifyOtp("+919811111111", "000000x")).rejects.toThrow();
  });

  it("accepts the fixed code as the authenticator code for a listed admin only", async () => {
    await provisionAdmin(
      { phone: "+919000000002", name: "Dev Admin" },
      devStores.users,
      devStores.factors,
      secretsFromEnv(devEnv).encryptionKey,
    );
    await devAuth.requestOtp("+919000000002");
    const result = await devAuth.verifyOtp("+919000000002", "123456", "123456");
    expect(result.kind).toBe("session");

    await provisionAdmin(
      { phone: "+919822222222", name: "Real Admin" },
      devStores.users,
      devStores.factors,
      secretsFromEnv(devEnv).encryptionKey,
    );
    await devAuth.requestOtp("+919822222222");
    const code = devSms.latestCode();
    const other = await devAuth.verifyOtp("+919822222222", code, "123456");
    expect(other.kind).toBe("mfa");
  });

  it("is off unless phones are listed, and refused in production", () => {
    expect(authPolicy(env).devLogin).toBeUndefined();
    expect(() =>
      loadEnv({ ...testEnv, NODE_ENV: "production", DEV_LOGIN_PHONES: "+919000000001" }),
    ).toThrow(/DEV_LOGIN_PHONES/);
    expect(() => loadEnv({ ...testEnv, DEV_LOGIN_PHONES: "9000000001" })).toThrow(
      /E\.164/,
    );
  });
});
