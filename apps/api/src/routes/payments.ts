import { Router, type Request } from "express";
import { z } from "zod";
import type { Actor, AuthService } from "../auth/service.js";
import type { PaymentService } from "../domain/payments.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

const refundSchema = z.object({
  amountPaise: z.number().int().positive().optional(),
  reason: z.string().trim().min(1).max(500),
});

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
const idSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

export function paymentRouter(auth: AuthService, payments: PaymentService): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.post(
    "/bookings/:id/payment-order",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      res.json(await payments.createOrder(actor(res), id));
    },
  );

  router.post(
    "/bookings/:id/payment/verify",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(verifySchema, req.body);
      res.json(
        await payments.verifyCheckout(actor(res), id, {
          orderId: body.razorpay_order_id,
          paymentId: body.razorpay_payment_id,
          signature: body.razorpay_signature,
        }),
      );
    },
  );

  router.post("/webhooks/razorpay", async (req, res) => {
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!raw) throw new HttpError(400, "Invalid webhook");
    const signature = req.header("x-razorpay-signature") ?? "";
    const eventId = req.header("x-razorpay-event-id") ?? "";
    res.json(await payments.handleWebhook(raw, signature, eventId));
  });

  router.post(
    "/admin/bookings/:id/refunds",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(refundSchema, req.body);
      res.json(await payments.refund(actor(res), id, body.amountPaise, body.reason));
    },
  );

  router.get(
    "/admin/payments/reconciliation",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      const day = parse(
        daySchema,
        typeof req.query.date === "string" ? req.query.date : "",
      );
      res.json(await payments.reconcile(day));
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
