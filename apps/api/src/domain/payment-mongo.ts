import { Types } from "mongoose";
import type { PaymentLedger, PaymentRecord, RefundRecord } from "./payment-ledger.js";
import { Payment, Refund, WebhookEvent } from "../models/payments.js";

export function mongoPaymentLedger(): PaymentLedger {
  return {
    async paymentForBooking(bookingId) {
      const doc = await Payment.findOne({ bookingId: asId(bookingId) }).lean();
      return doc ? paymentFrom(doc) : null;
    },
    async openPayment(bookingId) {
      const doc = await Payment.findOne({
        bookingId: asId(bookingId),
        status: "created",
      }).lean();
      return doc ? paymentFrom(doc) : null;
    },
    async insertPayment(input) {
      const doc = await Payment.create({
        bookingId: input.bookingId,
        amountPaise: input.amountPaise,
        status: "created",
      });
      return paymentFrom(doc);
    },
    async paymentForOrder(orderId) {
      const doc = await Payment.findOne({ razorpayOrderId: orderId }).lean();
      return doc ? paymentFrom(doc) : null;
    },
    async paymentForRazorpayId(paymentId) {
      const doc = await Payment.findOne({ razorpayPaymentId: paymentId }).lean();
      return doc ? paymentFrom(doc) : null;
    },
    async savePayment(payment) {
      await Payment.updateOne(
        { _id: asId(payment.id) },
        {
          $set: {
            amountPaise: payment.amountPaise,
            status: payment.status,
            razorpayOrderId: payment.razorpayOrderId,
            razorpayPaymentId: payment.razorpayPaymentId,
            capturedAt: payment.capturedAt,
          },
        },
      );
    },
    async refundsForPayment(paymentId) {
      const docs = await Refund.find({ paymentId: asId(paymentId) }).lean();
      return docs.map(refundFrom);
    },
    async insertRefund(input) {
      const doc = await Refund.create({
        ...input,
        status: "pending",
      });
      return refundFrom(doc);
    },
    async saveRefund(refund) {
      await Refund.updateOne(
        { _id: asId(refund.id) },
        { $set: { status: refund.status, razorpayRefundId: refund.razorpayRefundId } },
      );
    },
    async hasEvent(eventId) {
      const doc = await WebhookEvent.findOne({ eventId }).lean();
      return doc !== null;
    },
    async claimEvent(eventId, event) {
      await WebhookEvent.updateOne(
        { eventId },
        { $setOnInsert: { eventId, event, at: new Date() } },
        { upsert: true },
      );
    },
    async capturedBetween(from, to) {
      const docs = await Payment.find({
        status: "captured",
        capturedAt: { $gte: from, $lt: to },
      }).lean();
      return docs.map(paymentFrom);
    },
    async refundsBetween(from, to) {
      const docs = await Refund.find({ createdAt: { $gte: from, $lt: to } }).lean();
      return docs.map(refundFrom);
    },
  };
}

function paymentFrom(doc: {
  _id: unknown;
  bookingId: unknown;
  amountPaise: number;
  status: PaymentRecord["status"];
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  capturedAt?: Date | null;
}): PaymentRecord {
  return {
    id: String(doc._id),
    bookingId: String(doc.bookingId),
    amountPaise: doc.amountPaise,
    status: doc.status,
    razorpayOrderId: doc.razorpayOrderId ?? undefined,
    razorpayPaymentId: doc.razorpayPaymentId ?? undefined,
    capturedAt: doc.capturedAt ?? undefined,
  };
}

function refundFrom(doc: {
  _id: unknown;
  bookingId: unknown;
  paymentId: unknown;
  amountPaise: number;
  reason: string;
  status: RefundRecord["status"];
  razorpayRefundId?: string | null;
  createdAt?: Date;
}): RefundRecord {
  return {
    id: String(doc._id),
    bookingId: String(doc.bookingId),
    paymentId: String(doc.paymentId),
    amountPaise: doc.amountPaise,
    reason: doc.reason,
    status: doc.status,
    razorpayRefundId: doc.razorpayRefundId ?? undefined,
    createdAt: doc.createdAt,
  };
}

function asId(id: string): Types.ObjectId | null {
  return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
}
