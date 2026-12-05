import { Router } from "express";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import type { HandoverService } from "../domain/handover.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";

const idSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid id");
const keySchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((value) => !/^https?:\/\//i.test(value), "Photos must be private file keys");

const pickupSchema = z.object({
  licenceSeen: z.literal(true, { error: "Confirm that the original licence was seen" }),
  photoKeys: z.array(keySchema).max(12).default([]),
  odometerKm: z.number().int().nonnegative().optional(),
  fuelNote: z.string().trim().min(1).max(200).optional(),
  balancePaise: z.number().int().nonnegative(),
  depositPaise: z.number().int().nonnegative(),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

const damageSchema = z.object({
  description: z.string().trim().min(1).max(300),
  amountPaise: z.number().int().nonnegative(),
  photoKeys: z.array(keySchema).min(1).max(8),
});

const returnSchema = z.object({
  photoKeys: z.array(keySchema).max(12).default([]),
  odometerKm: z.number().int().nonnegative().optional(),
  fuelNote: z.string().trim().min(1).max(200).optional(),
  damage: z.array(damageSchema).max(20).default([]),
});

const decisionSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("accept"),
    // Older apps still send this. The advance is not refunded, so nothing to confirm.
    depositRefundConfirmed: z.boolean().optional(),
  }),
  z.object({
    decision: z.literal("dispute"),
    reason: z.string().trim().min(1).max(500),
  }),
]);

export function handoverRouter(auth: AuthService, handovers: HandoverService): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.post(
    "/bookings/:id/handover-code",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      res.json(await handovers.issueCode(actor(res), id));
    },
  );

  router.post(
    "/bookings/:id/handover",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(pickupSchema, req.body);
      res.json(await handovers.pickup(actor(res), id, body));
    },
  );

  router.post(
    "/bookings/:id/return",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(returnSchema, req.body);
      res.json(await handovers.returnVehicle(actor(res), id, body));
    },
  );

  router.get("/bookings/:id/bill", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    res.json(await handovers.bill(actor(res), id));
  });

  router.post(
    "/bookings/:id/bill",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(decisionSchema, req.body);
      res.json(await handovers.decide(actor(res), id, body));
    },
  );

  return router;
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
