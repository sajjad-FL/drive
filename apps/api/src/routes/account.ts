import { Router, type Response } from "express";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import { deleteAccount } from "../domain/account.js";
import type { BookingService } from "../domain/booking.js";
import type { CatalogService } from "../domain/catalog.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";
import type { PushTokens } from "./notifications.js";
import type { UploadService } from "../storage/uploads.js";

const deletionSchema = z.object({
  confirm: z.literal("delete my account"),
});

export function accountRouter(
  auth: AuthService,
  bookings: BookingService,
  catalog: CatalogService,
  uploads: UploadService,
  tokens: PushTokens,
): Router {
  const router = Router();
  const guards = createGuards(auth);

  router.get("/account/me", guards.requireAuth, async (_req, res) => {
    res.json(await auth.profile(actor(res).userId));
  });

  router.post("/account/deletion", guards.requireAuth, async (req, res) => {
    parse(deletionSchema, req.body);
    await deleteAccount({
      actor: actor(res),
      auth,
      bookings,
      catalog,
      uploads,
      tokens,
    });
    res.status(204).end();
  });

  return router;
}

function actor(res: Response): Actor {
  const value = res.locals.actor as Actor | undefined;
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
