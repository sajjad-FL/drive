import { Router } from "express";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";

const PUSH_TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

const tokenSchema = z.object({
  token: z.string().regex(PUSH_TOKEN, "Push token must be an Expo push token"),
});

export interface PushTokens {
  save(userId: string, token: string): Promise<void>;
  /** Drops the token only when it is the one stored for this account. */
  clear(userId: string, token: string): Promise<void>;
  unset(userId: string): Promise<void>;
}

export function pushTokenFrom(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || !("pushToken" in body)) return;
  const token = body.pushToken;
  return typeof token === "string" && PUSH_TOKEN.test(token) ? token : undefined;
}

export function memoryPushTokens(): PushTokens & {
  read(userId: string): string | undefined;
} {
  const saved = new Map<string, string>();
  return {
    async save(userId, token) {
      saved.set(userId, token);
    },
    async clear(userId, token) {
      if (saved.get(userId) === token) saved.delete(userId);
    },
    async unset(userId) {
      saved.delete(userId);
    },
    read(userId) {
      return saved.get(userId);
    },
  };
}

export function notificationRouter(auth: AuthService, tokens: PushTokens): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.post("/notifications/push-token", guards.requireAuth, async (req, res) => {
    const body = parse(tokenSchema, req.body);
    await tokens.save(actor(res).userId, body.token);
    res.json({ saved: true });
  });

  return router;
}

function actor(res: { locals: { actor?: Actor } }): Actor {
  const value = res.locals.actor;
  if (!value) throw new HttpError(401, "Sign in required");
  return value;
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
