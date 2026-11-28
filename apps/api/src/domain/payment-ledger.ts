import { randomUUID } from "node:crypto";
import type { MemoryBookingStore } from "./booking-memory.js";

export type PaymentRecord = MemoryBookingStore["payments"][number];
export type RefundRecord = MemoryBookingStore["refunds"][number];

export interface PaymentLedger {
  paymentForBooking(bookingId: string): Promise<PaymentRecord | null>;
  openPayment(bookingId: string): Promise<PaymentRecord | null>;
  insertPayment(input: {
    bookingId: string;
    amountPaise: number;
  }): Promise<PaymentRecord>;
  paymentForOrder(orderId: string): Promise<PaymentRecord | null>;
  paymentForRazorpayId(paymentId: string): Promise<PaymentRecord | null>;
  savePayment(payment: PaymentRecord): Promise<void>;
  refundsForPayment(paymentId: string): Promise<RefundRecord[]>;
  insertRefund(input: {
    bookingId: string;
    paymentId: string;
    amountPaise: number;
    reason: string;
  }): Promise<RefundRecord>;
  saveRefund(refund: RefundRecord): Promise<void>;
  hasEvent(eventId: string): Promise<boolean>;
  claimEvent(eventId: string, event: string): Promise<void>;
  capturedBetween(from: Date, to: Date): Promise<PaymentRecord[]>;
  refundsBetween(from: Date, to: Date): Promise<RefundRecord[]>;
}

export function memoryPaymentLedger(store: MemoryBookingStore): PaymentLedger {
  return {
    async paymentForBooking(bookingId) {
      return store.payments.find((row) => row.bookingId === bookingId) ?? null;
    },
    async openPayment(bookingId) {
      return (
        store.payments.find(
          (row) => row.bookingId === bookingId && row.status === "created",
        ) ?? null
      );
    },
    async insertPayment(input) {
      const payment: PaymentRecord = {
        ...input,
        id: `pay_${randomUUID()}`,
        status: "created",
      };
      store.payments.push(payment);
      return payment;
    },
    async paymentForOrder(orderId) {
      return store.payments.find((row) => row.razorpayOrderId === orderId) ?? null;
    },
    async paymentForRazorpayId(paymentId) {
      return store.payments.find((row) => row.razorpayPaymentId === paymentId) ?? null;
    },
    async savePayment(payment) {
      const index = store.payments.findIndex((row) => row.id === payment.id);
      if (index === -1) store.payments.push(payment);
      else store.payments[index] = payment;
    },
    async refundsForPayment(paymentId) {
      return store.refunds.filter((row) => row.paymentId === paymentId);
    },
    async insertRefund(input) {
      const refund: RefundRecord = {
        ...input,
        id: `refund_${randomUUID()}`,
        status: "pending",
        createdAt: new Date(),
      };
      store.refunds.push(refund);
      return refund;
    },
    async saveRefund(refund) {
      const index = store.refunds.findIndex((row) => row.id === refund.id);
      if (index === -1) store.refunds.push(refund);
      else store.refunds[index] = refund;
    },
    async hasEvent(eventId) {
      return store.webhookEventIds.includes(eventId);
    },
    async claimEvent(eventId) {
      if (!store.webhookEventIds.includes(eventId)) store.webhookEventIds.push(eventId);
    },
    async capturedBetween(from, to) {
      return store.payments.filter(
        (row) =>
          row.status === "captured" &&
          row.capturedAt !== undefined &&
          row.capturedAt >= from &&
          row.capturedAt < to,
      );
    },
    async refundsBetween(from, to) {
      return store.refunds.filter(
        (row) =>
          row.createdAt !== undefined && row.createdAt >= from && row.createdAt < to,
      );
    },
  };
}
