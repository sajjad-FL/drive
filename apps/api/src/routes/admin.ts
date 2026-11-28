import { Router } from "express";
import { z } from "zod";
import type { AuthService } from "../auth/service.js";
import type { Actor } from "../auth/service.js";
import type { Env } from "../config/env.js";
import type { BookingService } from "../domain/booking.js";
import type { CatalogService } from "../domain/catalog.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";
import type { UploadService } from "../storage/uploads.js";

const settingsSchema = z.object({
  bookingFeeBps: z.number().int().nonnegative(),
  paymentHoldMinutes: z.number().int().nonnegative(),
  partnerAcceptMinutes: z.number().int().nonnegative(),
  bookingGapMinutes: z.number().int().nonnegative(),
  fullRefundCancelHours: z.number().int().nonnegative(),
  lateCancelKeepFeeBps: z.number().int().nonnegative(),
  noShowAfterHours: z.number().int().nonnegative(),
  freeDateChangeMinHours: z.number().int().nonnegative(),
  freeDateChangeCount: z.number().int().nonnegative(),
  breakdownCallMinutes: z.number().int().nonnegative(),
  breakdownFixHours: z.number().int().nonnegative(),
  deliveryFeePerKmPaise: z.number().int().nonnegative(),
  pickupReminderHours: z.number().int().nonnegative(),
  readyReplyMinutes: z.number().int().nonnegative(),
  handoverPhotoMin: z.number().int().positive(),
  idDocumentRetentionDays: z.number().int().nonnegative(),
  carsEnabled: z.boolean(),
  documentWarnDays: z.array(z.number().int().positive()).min(1).max(6),
});

const couponSchema = z.object({
  customerId: z.string().trim().min(1),
  amountPaise: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500),
  expiresAt: z.iso.datetime(),
});

export function adminRouter(
  auth: AuthService,
  catalog: CatalogService,
  bookings: BookingService,
  uploads: UploadService,
  env: Env,
): Router {
  const guards = createGuards(auth);
  const router = Router();
  const admin = [guards.requireAuth, guards.requireRole("admin")] as const;

  router.get("/admin/desk", ...admin, async (_req, res, next) => {
    try {
      const actor = readActor(res);
      const now = new Date();
      const [queue, board] = await Promise.all([
        catalog.queue(actor),
        bookings.adminBoard(actor, now),
      ]);
      const urls = await signedPhotos(catalog, uploads, env, actor, board, now);
      res.json({
        queue,
        bookings: board.bookings,
        todayPickupIds: board.todayPickupIds,
        todayReturnIds: board.todayReturnIds,
        cases: cases(board, urls),
        refunds: board.refunds,
        coupons: board.coupons,
        settings: board.settings,
        audits: queue.audits,
        reports: board.reports,
        vehicles: queue.vehicles,
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/admin/settings", ...admin, async (req, res) => {
    const body = parse(settingsSchema, req.body);
    await bookings.saveSettings(readActor(res), body);
    res.status(204).end();
  });

  router.post("/admin/coupons", ...admin, async (req, res) => {
    const body = parse(couponSchema, req.body);
    res.status(201).json(
      await bookings.issueCoupon(readActor(res), {
        customerId: body.customerId,
        amountPaise: body.amountPaise,
        reason: body.reason,
        expiresAt: new Date(body.expiresAt),
      }),
    );
  });

  return router;
}

function cases(
  board: Awaited<ReturnType<BookingService["adminBoard"]>>,
  urls: Map<string, string>,
) {
  const ids = new Set<string>([
    ...board.incidents.map((row) => row.bookingId),
    ...board.disputes.map((row) => row.bookingId),
    ...board.handovers.map((row) => row.bookingId),
  ]);
  return [...ids].map((bookingId) => {
    const incident = board.incidents.find((row) => row.bookingId === bookingId);
    const dispute = board.disputes.find((row) => row.bookingId === bookingId);
    const pickup = board.handovers.find(
      (row) => row.bookingId === bookingId && row.kind === "pickup",
    );
    const returned = board.handovers.find(
      (row) => row.bookingId === bookingId && row.kind === "return",
    );
    return {
      bookingId,
      incident: incident
        ? {
            kind: incident.kind,
            notes: incident.notes,
            outcome: incident.outcome,
            at: incident.at,
            photoUrl: urls.get(incident.photoKey) ?? "",
          }
        : null,
      dispute: dispute
        ? {
            reason: dispute.reason,
            status: dispute.status,
            resolution: dispute.resolution,
            refundPaise: dispute.refundPaise,
            photoUrls: links(dispute.evidenceKeys, urls),
          }
        : null,
      pickupPhotoUrls: links(pickup?.photoKeys ?? [], urls),
      returnPhotoUrls: links(
        [...(returned?.photoKeys ?? []), ...(returned?.damageKeys ?? [])],
        urls,
      ),
    };
  });
}

async function signedPhotos(
  catalog: CatalogService,
  uploads: UploadService,
  env: Env,
  actor: Actor,
  board: Awaited<ReturnType<BookingService["adminBoard"]>>,
  now: Date,
): Promise<Map<string, string>> {
  const keys = new Set<string>();
  for (const incident of board.incidents)
    if (incident.photoKey) keys.add(incident.photoKey);
  for (const dispute of board.disputes)
    for (const key of dispute.evidenceKeys) keys.add(key);
  for (const handover of board.handovers) {
    for (const key of handover.photoKeys) keys.add(key);
    for (const key of handover.damageKeys) keys.add(key);
  }
  const urls = new Map<string, string>();
  for (const key of keys) {
    if (!key.startsWith("documents/") || key.includes("..")) continue;
    await catalog.logPhotoAccess(actor, key, now);
    urls.set(key, await uploads.presignPrivateGet(key, env.PRESIGN_TTL_SECONDS));
  }
  return urls;
}

function links(keys: readonly string[], urls: Map<string, string>): string[] {
  return keys.flatMap((key) => {
    const url = urls.get(key);
    return url ? [url] : [];
  });
}

function readActor(res: { locals: { actor?: Actor } }): Actor {
  const actor = res.locals.actor;
  if (!actor) throw new HttpError(401, "Sign in required");
  return actor;
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
