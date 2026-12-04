import { Router } from "express";
import { z } from "zod";
import type { Actor } from "../auth/service.js";
import type { AuthService } from "../auth/service.js";
import type { BookingService } from "../domain/booking.js";
import type { PaymentService } from "../domain/payments.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";

const tripSchema = z
  .object({
    vehicleId: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid vehicle"),
    pickupAt: z.iso.datetime(),
    returnAt: z.iso.datetime(),
    delivery: z
      .object({
        latitude: z.number().gte(-90).lte(90),
        longitude: z.number().gte(-180).lte(180),
      })
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.returnAt) <= Date.parse(value.pickupAt)) {
      ctx.addIssue({ code: "custom", message: "Return must be after pickup" });
    }
  });

const acceptSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
});

const rejectSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

const idSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

export function bookingRouter(
  auth: AuthService,
  bookings: BookingService,
  payments: PaymentService,
): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.get("/bookings", guards.requireAuth, async (req, res) => {
    res.json({ bookings: await bookings.listMine(actor(res)) });
  });

  router.get("/bookings/:id", guards.requireAuth, async (req, res) => {
    const id = parse(idSchema, param(req.params.id));
    res.json(await bookings.openFor(actor(res), id));
  });

  router.post(
    "/bookings/quote",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const body = parse(tripSchema, req.body);
      const price = await bookings.quote(actor(res), {
        vehicleId: body.vehicleId,
        pickupAt: new Date(body.pickupAt),
        returnAt: new Date(body.returnAt),
        delivery: body.delivery,
      });
      res.json({ price });
    },
  );

  router.post(
    "/bookings",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const body = parse(tripSchema, req.body);
      const booking = await bookings.create(actor(res), {
        vehicleId: body.vehicleId,
        pickupAt: new Date(body.pickupAt),
        returnAt: new Date(body.returnAt),
        delivery: body.delivery,
      });
      if (booking.status !== "PAYMENT_PENDING") {
        // No payment: the request is already with the dealer.
        res.status(201).json(booking);
        return;
      }
      const razorpay = await payments.createOrder(actor(res), booking.id);
      res.status(201).json({ ...booking, razorpay });
    },
  );

  router.post(
    "/bookings/:id/accept",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(acceptSchema, req.body ?? {});
      const booking = await bookings.accept(
        actor(res),
        id,
        new Date(),
        body.reason ?? "Partner accepted",
      );
      res.json(booking);
    },
  );

  router.post(
    "/bookings/:id/ready",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      res.json(await bookings.confirmReady(actor(res), id, new Date()));
    },
  );

  router.post(
    "/bookings/:id/reject",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (req, res) => {
      const id = parse(idSchema, param(req.params.id));
      const body = parse(rejectSchema, req.body);
      const booking = await bookings.reject(actor(res), id, body.reason, new Date());
      try {
        await payments.submitPendingRefunds(booking.id);
      } catch (error) {
        if (!(error instanceof HttpError) || error.statusCode !== 502) throw error;
      }
      res.json(booking);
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
