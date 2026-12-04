import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import {
  otpRequestSchema,
  otpVerifySchema,
  passwordResetSchema,
  passwordSignInSchema,
  refreshSessionSchema,
  signUpSchema,
  signUpStartSchema,
  totpVerifySchema,
} from "@drivekhom/shared";
import { z } from "zod";
import type { AuthService, VerifyResult } from "../auth/service.js";
import { clearRefreshCookie, readRefreshCookie, refreshCookie } from "../auth/cookies.js";
import type { Account, ClientKind, SessionTokens } from "../auth/types.js";
import type { Env } from "../config/env.js";
import { HttpError } from "../http/errors.js";
import { pushTokenFrom, type PushTokens } from "./notifications.js";

export function authRouter(env: Env, auth: AuthService, tokens: PushTokens): Router {
  const router = Router();
  const otpIpLimit = rateLimit({
    windowMs: env.OTP_SEND_WINDOW_MS,
    limit: env.OTP_IP_LIMIT,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests" },
    // The per-phone send and attempt limits in the auth service still apply.
    skip: () => env.NODE_ENV === "development",
  });

  router.post("/auth/otp/request", otpIpLimit, async (req, res) => {
    const body = parseBody(otpRequestSchema, req.body);
    const result = await auth.requestOtp(body.phone);
    res.status(200).json({
      ok: true,
      expiresIn: result.expiresIn,
      // ponytail: development only. Production must not return the code.
      ...(env.NODE_ENV === "development" ? { devCode: result.code } : {}),
    });
  });

  router.post("/auth/otp/verify", otpIpLimit, async (req, res) => {
    const body = parseBody(otpVerifySchema, req.body);
    const result = await auth.verifyOtp(body.phone, body.code, body.totp);
    if (result.kind === "mfa") {
      res.status(200).json({ secondFactorRequired: true, mfaToken: result.mfaToken });
      return;
    }
    sendSession(res, body.client, result.tokens, result.account);
  });

  router.post("/auth/signup/start", otpIpLimit, async (req, res) => {
    const body = parseBody(signUpStartSchema, req.body);
    const result = await auth.startSignUp(body.phone);
    res.status(200).json({
      ok: true,
      expiresIn: result.expiresIn,
      // ponytail: development only. Production must not return the code.
      ...(env.NODE_ENV === "development" ? { devCode: result.code } : {}),
    });
  });

  router.post("/auth/signup", otpIpLimit, async (req, res) => {
    const body = parseBody(signUpSchema, req.body);
    const result = await auth.signUp(body.name, body.phone, body.password, body.code);
    sendResult(res, body.client, result);
  });

  router.post("/auth/password", otpIpLimit, async (req, res) => {
    const body = parseBody(passwordSignInSchema, req.body);
    const result = await auth.signIn(body.phone, body.password, body.totp);
    sendResult(res, body.client, result);
  });

  router.post("/auth/password/reset", otpIpLimit, async (req, res) => {
    const body = parseBody(passwordResetSchema, req.body);
    const result = await auth.resetPassword(body.phone, body.code, body.password);
    sendResult(res, body.client, result);
  });

  router.post("/auth/totp", otpIpLimit, async (req, res) => {
    const body = parseBody(totpVerifySchema, req.body);
    const result = await auth.verifyTotp(body.mfaToken, body.code);
    sendSession(res, body.client, result.tokens, result.account);
  });

  router.post("/auth/refresh", async (req, res) => {
    const body = parseBody(refreshSessionSchema, req.body);
    const refreshToken = refreshTokenFor(req, body, env);
    const result = await auth.refresh(refreshToken);
    sendSession(res, body.client, result.tokens, result.account);
  });

  router.post("/auth/logout", async (req, res) => {
    const body = parseBody(refreshSessionSchema, req.body);
    const refreshToken = presentedRefreshToken(req, body, env);
    const userId = refreshToken ? await auth.logout(refreshToken) : null;
    const pushToken = pushTokenFrom(req.body);
    if (userId && pushToken) await tokens.clear(userId, pushToken);
    if (body.client === "web") res.setHeader("Set-Cookie", clearRefreshCookie());
    res.status(204).end();
  });

  return router;
}

function sendResult(res: Response, client: ClientKind, result: VerifyResult): void {
  if (result.kind === "mfa") {
    res.status(200).json({ secondFactorRequired: true, mfaToken: result.mfaToken });
    return;
  }
  sendSession(res, client, result.tokens, result.account);
}

function sendSession(
  res: Response,
  client: ClientKind,
  tokens: SessionTokens,
  account: Account,
): void {
  const user = {
    id: account.id,
    phone: account.phone,
    name: account.name,
    role: account.role,
  };
  if (client === "web") {
    res.setHeader(
      "Set-Cookie",
      refreshCookie(tokens.refreshToken, tokens.refreshExpiresIn),
    );
    res.status(200).json({
      accessToken: tokens.accessToken,
      accessExpiresIn: tokens.accessExpiresIn,
      refreshExpiresIn: tokens.refreshExpiresIn,
      user,
    });
    return;
  }
  res.status(200).json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessExpiresIn: tokens.accessExpiresIn,
    refreshExpiresIn: tokens.refreshExpiresIn,
    user,
  });
}

function refreshTokenFor(
  req: Request,
  body: { client: ClientKind; refreshToken?: string },
  env: Env,
): string {
  const token = presentedRefreshToken(req, body, env);
  if (!token) throw new HttpError(401, "Session expired");
  return token;
}

function presentedRefreshToken(
  req: Request,
  body: { client: ClientKind; refreshToken?: string },
  env: Env,
): string | undefined {
  if (body.client === "web") {
    const origin = req.header("origin");
    if (!origin || !env.corsOrigins.includes(origin)) {
      throw new HttpError(403, "Forbidden");
    }
    return readRefreshCookie(req.header("cookie"));
  }
  return body.refreshToken;
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
