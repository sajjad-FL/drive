import { Router } from "express";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import type { PaymentService } from "../domain/payments.js";
import type { TripService } from "../domain/trip.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";

const idSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid id");
const keySchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((value) => !/^https?:\/\//i.test(value), "Photos must be private file keys");

const whenSchema = z
  .object({
    pickupAt: z.iso.datetime(),
    returnAt: z.iso.datetime(),
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.returnAt) <= Date.parse(value.pickupAt)) {
      ctx.addIssue({ code: "custom", message: "Return must be after pickup" });
    }
  });

const pointSchema = z.object({
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
});

const disputeSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  evidenceKeys: z.array(keySchema).min(1).max(8),
});

const decisionSchema = z.object({
  outcome: z.enum(["completed", "cancelled"]),
  resolution: z.string().trim().min(1).max(500),
  refundPaise: z.number().int().nonnegative().optional(),
});

const reviewSchema = z.object({
  rating: z.number().int().gte(1).lte(5),
  comment: z.string().trim().max(1000).default(""),
});

export function tripRouter(
  auth: AuthService,
  trips: TripService,
  payments: PaymentService,
): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.post("/bookings/:id/cancel", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const result = await trips.cancel(actor(res), id, new Date());
    if (result.refundPaise > 0) await submit(payments, id);
    res.json(result);
  });

  router.post("/bookings/:id/date", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(whenSchema, req.body);
    res.json(
      await trips.changeDates(
        actor(res),
        id,
        { pickupAt: new Date(body.pickupAt), returnAt: new Date(body.returnAt) },
        new Date(),
      ),
    );
  });

  router.post("/bookings/:id/extension", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(z.object({ returnAt: z.iso.datetime() }), req.body);
    res.json(
      await trips.requestExtension(actor(res), id, new Date(body.returnAt), new Date()),
    );
  });

  router.post("/bookings/:id/breakdown", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(pointSchema.extend({ photoKey: keySchema }), req.body);
    res.status(201).json(await trips.reportBreakdown(actor(res), id, body, new Date()));
  });

  router.post("/bookings/:id/breakdown/call", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    res.json(await trips.callBreakdown(actor(res), id, new Date()));
  });

  router.post("/bookings/:id/breakdown/fixed", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    res.json(await trips.fixBreakdown(actor(res), id, new Date()));
  });

  router.post("/bookings/:id/replacement", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(z.object({ vehicleId: idSchema }), req.body);
    res.json(await trips.replaceVehicle(actor(res), id, body.vehicleId, new Date()));
  });

  router.post("/bookings/:id/unused-refund", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const result = await trips.refundUnusedTime(actor(res), id, new Date());
    if (result.refundPaise > 0) await submit(payments, id);
    res.json(result);
  });

  router.post("/bookings/:id/sos", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(pointSchema, req.body);
    res.json(await trips.sos(actor(res), id, body, new Date()));
  });

  router.post("/bookings/:id/disputes", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(disputeSchema, req.body);
    res.status(201).json(await trips.openDispute(actor(res), id, body, new Date()));
  });

  router.post(
    "/admin/bookings/:id/dispute",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(decisionSchema, req.body);
      const result = await trips.decideDispute(actor(res), id, body, new Date());
      if (result.refundPaise > 0) await submit(payments, id);
      res.json(result);
    },
  );

  router.post("/bookings/:id/review", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    const body = parse(reviewSchema, req.body);
    res.status(201).json(await trips.review(actor(res), id, body));
  });

  return router;
}

async function submit(payments: PaymentService, bookingId: string) {
  try {
    await payments.submitPendingRefunds(bookingId);
  } catch (error) {
    if (!(error instanceof HttpError) || error.statusCode !== 502) throw error;
  }
}

function actor(res: { locals: { actor?: Actor } }): Actor {
  const value = res.locals.actor;
  if (!value) throw new HttpError(401, "Sign in required");
  return value;
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
