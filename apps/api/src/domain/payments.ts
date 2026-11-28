import { z } from "zod";
import type { Actor } from "../auth/service.js";
import type { BookingService } from "./booking.js";
import { HttpError } from "../http/errors.js";
import type { PaymentLedger, RefundRecord } from "./payment-ledger.js";
import {
  decideCapture,
  kolkataDayBounds,
  reconcilePayments,
  refundPaise,
  type Reconciliation,
} from "./payment-rules.js";
import {
  paymentSignatureMatches,
  webhookSignatureMatches,
  type RazorpayGateway,
} from "./razorpay.js";

const LATE_REFUND = "Payment arrived after the hold expired";

const webhookSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z
      .object({
        entity: z.object({
          id: z.string().min(1),
          order_id: z.string().min(1),
          amount: z.number().int().nonnegative(),
          status: z.string(),
          currency: z.string(),
        }),
      })
      .optional(),
    refund: z
      .object({
        entity: z.object({
          id: z.string().min(1),
          payment_id: z.string().min(1),
          amount: z.number().int().nonnegative(),
          status: z.string(),
        }),
      })
      .optional(),
  }),
});

export type CheckoutOrder = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
};

export function createPaymentService(input: {
  bookings: BookingService;
  ledger: PaymentLedger;
  gateway: RazorpayGateway;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  onExtraFeePaid?: (
    bookingId: string,
    amountPaise: number,
    paymentId: string,
    now: Date,
  ) => Promise<void>;
}) {
  return {
    async createOrder(actor: Actor, bookingId: string): Promise<CheckoutOrder> {
      const booking = await ownedBooking(input.bookings, actor, bookingId);
      if (booking.status !== "PAYMENT_PENDING") {
        throw new HttpError(409, "This booking is not waiting for payment");
      }
      const payment = await requiredPayment(input.ledger, bookingId);
      if (payment.amountPaise <= 0) {
        throw new HttpError(409, "There is no booking fee to pay");
      }
      if (payment.razorpayOrderId) {
        return orderView(input.keyId, payment.razorpayOrderId, payment.amountPaise);
      }
      const order = await input.gateway.createOrder({
        amountPaise: payment.amountPaise,
        receipt: bookingId,
        notes: { bookingId },
      });
      payment.razorpayOrderId = order.id;
      await input.ledger.savePayment(payment);
      return orderView(input.keyId, order.id, payment.amountPaise);
    },

    async payExtra(
      actor: Actor,
      bookingId: string,
      amountPaise: number,
    ): Promise<CheckoutOrder> {
      await ownedBooking(input.bookings, actor, bookingId);
      if (amountPaise <= 0) throw new HttpError(409, "There is no booking fee to pay");
      let payment = await input.ledger.openPayment(bookingId);
      if (!payment) {
        payment = await input.ledger.insertPayment({ bookingId, amountPaise });
      } else if (payment.amountPaise !== amountPaise) {
        payment.amountPaise = amountPaise;
        payment.razorpayOrderId = undefined;
        await input.ledger.savePayment(payment);
      }
      if (payment.razorpayOrderId) {
        return orderView(input.keyId, payment.razorpayOrderId, payment.amountPaise);
      }
      const order = await input.gateway.createOrder({
        amountPaise: payment.amountPaise,
        receipt: `${bookingId}-extra`,
        notes: { bookingId },
      });
      payment.razorpayOrderId = order.id;
      await input.ledger.savePayment(payment);
      return orderView(input.keyId, order.id, payment.amountPaise);
    },

    /** Checks the checkout signature. The booking stays put until the webhook. */
    async verifyCheckout(
      actor: Actor,
      bookingId: string,
      fields: { orderId: string; paymentId: string; signature: string },
    ) {
      const booking = await ownedBooking(input.bookings, actor, bookingId);
      const payment = await requiredPayment(input.ledger, bookingId);
      if (payment.razorpayOrderId !== fields.orderId) {
        throw new HttpError(400, "Payment does not match this booking");
      }
      if (
        !paymentSignatureMatches(
          fields.orderId,
          fields.paymentId,
          fields.signature,
          input.keySecret,
        )
      ) {
        throw new HttpError(400, "Invalid payment signature");
      }
      return { signatureValid: true as const, status: booking.status };
    },

    async handleWebhook(
      rawBody: Buffer,
      signature: string,
      eventId: string,
      now = new Date(),
    ) {
      if (!webhookSignatureMatches(rawBody, signature, input.webhookSecret)) {
        throw new HttpError(400, "Invalid webhook signature");
      }
      if (eventId !== "" && (await input.ledger.hasEvent(eventId))) {
        return { duplicate: true as const };
      }
      let json: unknown;
      try {
        json = JSON.parse(rawBody.toString("utf8"));
      } catch {
        throw new HttpError(400, "Invalid webhook");
      }
      const parsed = webhookSchema.safeParse(json);
      if (!parsed.success) throw new HttpError(400, "Invalid webhook");
      const event = parsed.data;
      if (event.event === "payment.captured" && event.payload.payment) {
        await applyCapture(input, event.payload.payment.entity, now);
      } else if (event.event === "payment.failed" && event.payload.payment) {
        await applyFailure(input.ledger, event.payload.payment.entity.order_id);
      } else if (
        (event.event === "refund.processed" || event.event === "refund.failed") &&
        event.payload.refund
      ) {
        await applyRefundEvent(
          input.ledger,
          event.payload.refund.entity,
          event.event === "refund.processed" ? "processed" : "failed",
        );
      }
      if (eventId !== "") await input.ledger.claimEvent(eventId, event.event);
      return { duplicate: false as const };
    },

    async refund(
      actor: Actor,
      bookingId: string,
      requestedPaise: number | undefined,
      reason: string,
    ) {
      if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
      const payment = await requiredPayment(input.ledger, bookingId);
      if (payment.status !== "captured") {
        throw new HttpError(409, "The booking fee has not been captured");
      }
      const amountPaise = refundPaise({
        capturedPaise: payment.amountPaise,
        refundedPaise: heldRefunds(await input.ledger.refundsForPayment(payment.id)),
        requestedPaise,
      });
      await input.ledger.insertRefund({
        bookingId,
        paymentId: payment.id,
        amountPaise,
        reason,
      });
      await submitPendingRefunds(input, bookingId);
      return { amountPaise };
    },

    submitPendingRefunds(bookingId: string) {
      return submitPendingRefunds(input, bookingId);
    },

    async reconcile(day: string): Promise<Reconciliation> {
      const bounds = kolkataDayBounds(day);
      const [localPayments, remotePayments, localRefunds, remoteRefunds] =
        await Promise.all([
          input.ledger.capturedBetween(bounds.from, bounds.to),
          input.gateway.listPayments(bounds.from, bounds.to),
          input.ledger.refundsBetween(bounds.from, bounds.to),
          input.gateway.listRefunds(bounds.from, bounds.to),
        ]);
      return reconcilePayments({
        localPayments: localPayments.flatMap((row) =>
          row.razorpayPaymentId
            ? [{ razorpayPaymentId: row.razorpayPaymentId, amountPaise: row.amountPaise }]
            : [],
        ),
        remotePayments: remotePayments.map((row) => ({
          id: row.id,
          amountPaise: row.amountPaise,
          status: row.status,
        })),
        localRefunds: localRefunds.flatMap((row) =>
          row.razorpayRefundId
            ? [{ razorpayRefundId: row.razorpayRefundId, amountPaise: row.amountPaise }]
            : [],
        ),
        remoteRefunds: remoteRefunds.map((row) => ({
          id: row.id,
          amountPaise: row.amountPaise,
        })),
      });
    },
  };
}

export type PaymentService = ReturnType<typeof createPaymentService>;

async function applyCapture(
  input: {
    bookings: BookingService;
    ledger: PaymentLedger;
    gateway: RazorpayGateway;
    onExtraFeePaid?: (
      bookingId: string,
      amountPaise: number,
      paymentId: string,
      now: Date,
    ) => Promise<void>;
  },
  remote: { id: string; order_id: string; amount: number; currency: string },
  now: Date,
) {
  if (remote.currency !== "INR")
    throw new HttpError(400, "Payment amount does not match the booking fee");
  const payment = await input.ledger.paymentForOrder(remote.order_id);
  if (!payment) return;
  const booking = await input.bookings.read(payment.bookingId);
  if (!booking) return;
  if (
    input.onExtraFeePaid &&
    (booking.status === "CONFIRMED" || booking.status === "ON_TRIP")
  ) {
    if (remote.amount !== payment.amountPaise) {
      throw new HttpError(400, "Payment amount does not match the booking fee");
    }
    if (payment.status !== "captured") {
      payment.status = "captured";
      payment.razorpayPaymentId = remote.id;
      payment.capturedAt = now;
      await input.ledger.savePayment(payment);
    }
    await input.onExtraFeePaid(payment.bookingId, payment.amountPaise, payment.id, now);
    await submitRefundsFor(input, payment);
    return;
  }
  const refundedPaise = heldRefunds(await input.ledger.refundsForPayment(payment.id));
  const decision = decideCapture({
    bookingStatus: booking.status,
    holdExpiresAt: booking.holdExpiresAt,
    now,
    localAmountPaise: payment.amountPaise,
    remoteAmountPaise: remote.amount,
    refundedPaise,
  });
  if (decision === "reject_amount") {
    throw new HttpError(400, "Payment amount does not match the booking fee");
  }
  if (decision === "confirm" || decision === "refund_late") {
    payment.status = "captured";
    payment.razorpayPaymentId = remote.id;
    payment.capturedAt = now;
    await input.ledger.savePayment(payment);
  }
  if (decision === "confirm")
    await input.bookings.markFeeCaptured(payment.bookingId, now);
  if (decision === "refund_late") {
    await input.bookings.expireUnpaid(payment.bookingId, now);
    const already = heldRefunds(await input.ledger.refundsForPayment(payment.id));
    if (already < payment.amountPaise) {
      await input.ledger.insertRefund({
        bookingId: payment.bookingId,
        paymentId: payment.id,
        amountPaise: payment.amountPaise - already,
        reason: LATE_REFUND,
      });
    }
  }
  await submitPendingRefunds(input, payment.bookingId);
}

async function applyFailure(ledger: PaymentLedger, orderId: string) {
  const payment = await ledger.paymentForOrder(orderId);
  if (!payment || payment.status === "captured") return;
  payment.status = "failed";
  await ledger.savePayment(payment);
}

async function applyRefundEvent(
  ledger: PaymentLedger,
  remote: { id: string; payment_id: string; amount: number },
  status: "processed" | "failed",
) {
  const payment = await ledger.paymentForRazorpayId(remote.payment_id);
  if (!payment) return;
  const refunds = await ledger.refundsForPayment(payment.id);
  const refund =
    refunds.find((row) => row.razorpayRefundId === remote.id) ??
    refunds.find((row) => !row.razorpayRefundId && row.amountPaise === remote.amount);
  if (!refund) return;
  refund.razorpayRefundId = remote.id;
  refund.status = status;
  await ledger.saveRefund(refund);
}

async function submitRefundsFor(
  input: { ledger: PaymentLedger; gateway: RazorpayGateway },
  payment: { id: string; razorpayPaymentId?: string },
) {
  if (!payment.razorpayPaymentId) return;
  const refunds = await input.ledger.refundsForPayment(payment.id);
  for (const refund of refunds) {
    if (refund.status !== "pending" || refund.razorpayRefundId) continue;
    const remote = await input.gateway.refund({
      paymentId: payment.razorpayPaymentId,
      amountPaise: refund.amountPaise,
      receipt: refund.id,
      idempotencyKey: idempotencyKey(refund.id),
    });
    refund.razorpayRefundId = remote.id;
    await input.ledger.saveRefund(refund);
  }
}

async function submitPendingRefunds(
  input: { ledger: PaymentLedger; gateway: RazorpayGateway },
  bookingId: string,
) {
  const payment = await input.ledger.paymentForBooking(bookingId);
  if (!payment) return;
  await submitRefundsFor(input, payment);
}

function heldRefunds(refunds: readonly RefundRecord[]): number {
  return refunds
    .filter((row) => row.status !== "failed")
    .reduce((sum, row) => sum + row.amountPaise, 0);
}

function idempotencyKey(refundId: string): string {
  const key = `dk-${refundId}`.replace(/[^A-Za-z0-9_-]/g, "");
  return key.length >= 10 ? key : key.padEnd(10, "0");
}

async function ownedBooking(bookings: BookingService, actor: Actor, bookingId: string) {
  if (actor.role !== "customer") throw new HttpError(403, "Forbidden");
  const booking = await bookings.read(bookingId);
  if (!booking || booking.customerId !== actor.userId)
    throw new HttpError(404, "Booking not found");
  return booking;
}

async function requiredPayment(ledger: PaymentLedger, bookingId: string) {
  const payment = await ledger.paymentForBooking(bookingId);
  if (!payment) throw new HttpError(404, "Booking not found");
  return payment;
}

function orderView(keyId: string, orderId: string, amountPaise: number): CheckoutOrder {
  return { keyId, orderId, amountPaise, currency: "INR" };
}
