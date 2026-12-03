import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";
import { Notification } from "../models/system.js";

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

export type InboxItem = {
  id: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
};

export interface Inbox {
  list(userId: string): Promise<InboxItem[]>;
  markRead(userId: string, ids: readonly string[]): Promise<void>;
}

const readSchema = z.object({
  ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(30),
});

export function memoryInbox(): Inbox & {
  add(input: { userId: string; title: string; body: string; href?: string }): string;
} {
  const rows: {
    id: string;
    userId: string;
    title: string;
    body: string;
    href: string;
    read: boolean;
    createdAt: string;
  }[] = [];
  let next = 0;
  return {
    add(input) {
      next += 1;
      const id = next.toString(16).padStart(24, "a");
      rows.push({
        id,
        userId: input.userId,
        title: input.title,
        body: input.body,
        href: input.href ?? "",
        read: false,
        createdAt: new Date().toISOString(),
      });
      return id;
    },
    async list(userId) {
      return rows
        .filter((row) => row.userId === userId)
        .map(({ userId: _userId, ...row }) => row);
    },
    async markRead(userId, ids) {
      const wanted = new Set(ids);
      for (const row of rows) {
        if (row.userId === userId && wanted.has(row.id)) row.read = true;
      }
    },
  };
}

export function mongoInbox(): Inbox {
  return {
    async list(userId) {
      if (!Types.ObjectId.isValid(userId)) return [];
      const docs = await Notification.find({ userId })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
      return docs.map((doc) => ({
        id: String(doc._id),
        title: doc.title,
        body: doc.body,
        href: safeHref(doc.href),
        read: doc.readAt != null,
        createdAt: doc.createdAt.toISOString(),
      }));
    },
    async markRead(userId, ids) {
      if (!Types.ObjectId.isValid(userId)) return;
      const objectIds = ids.filter((id) => Types.ObjectId.isValid(id));
      if (objectIds.length === 0) return;
      await Notification.updateMany(
        { userId, _id: { $in: objectIds }, readAt: null },
        { $set: { readAt: new Date() } },
      );
    },
  };
}

export function notificationRouter(
  auth: AuthService,
  tokens: PushTokens,
  inbox: Inbox = memoryInbox(),
): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.post("/notifications/push-token", guards.requireAuth, async (req, res) => {
    const body = parse(tokenSchema, req.body);
    await tokens.save(actor(res).userId, body.token);
    res.json({ saved: true });
  });

  router.get("/notifications", guards.requireAuth, async (_req, res) => {
    res.json({ notifications: await inbox.list(actor(res).userId) });
  });

  router.post("/notifications/read", guards.requireAuth, async (req, res) => {
    const body = parse(readSchema, req.body);
    await inbox.markRead(actor(res).userId, body.ids);
    res.json({ read: true });
  });

  return router;
}

function safeHref(href: unknown): string {
  return typeof href === "string" && href.startsWith("/") && !href.startsWith("//")
    ? href
    : "";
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
