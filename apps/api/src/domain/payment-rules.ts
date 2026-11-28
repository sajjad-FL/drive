import { HttpError } from "../http/errors.js";

export type CaptureDecision =
  "confirm" | "refund_late" | "already_done" | "reject_amount";

/** What a captured booking-fee payment is allowed to do. The webhook is the caller. */
export function decideCapture(input: {
  bookingStatus: string;
  holdExpiresAt?: Date;
  now: Date;
  localAmountPaise: number;
  remoteAmountPaise: number;
  refundedPaise: number;
}): CaptureDecision {
  if (input.remoteAmountPaise !== input.localAmountPaise) return "reject_amount";
  const holdOpen =
    input.bookingStatus === "PAYMENT_PENDING" &&
    input.holdExpiresAt !== undefined &&
    input.holdExpiresAt.getTime() > input.now.getTime();
  if (holdOpen) return "confirm";
  if (
    input.bookingStatus !== "PAYMENT_PENDING" &&
    input.bookingStatus !== "EXPIRED" &&
    input.bookingStatus !== "CANCELLED" &&
    input.bookingStatus !== "REJECTED"
  ) {
    return "already_done";
  }
  if (input.refundedPaise >= input.localAmountPaise) return "already_done";
  return "refund_late";
}

export function refundPaise(input: {
  capturedPaise: number;
  refundedPaise: number;
  requestedPaise?: number;
}): number {
  const room = input.capturedPaise - input.refundedPaise;
  const requested = input.requestedPaise ?? room;
  if (!Number.isInteger(requested) || requested <= 0 || requested > room) {
    throw new HttpError(409, "Refund is larger than the booking fee still held");
  }
  return requested;
}

export type LedgerMoney = { id: string; amountPaise: number };

export type Reconciliation = {
  missingLocally: string[];
  missingAtRazorpay: string[];
  amountMismatches: string[];
  refundsMissingLocally: string[];
  refundsMissingAtRazorpay: string[];
  refundAmountMismatches: string[];
};

export function reconcilePayments(input: {
  localPayments: { razorpayPaymentId: string; amountPaise: number }[];
  remotePayments: (LedgerMoney & { status: string })[];
  localRefunds: { razorpayRefundId: string; amountPaise: number }[];
  remoteRefunds: LedgerMoney[];
}): Reconciliation {
  const remoteCaptured = input.remotePayments.filter((row) => row.status === "captured");
  const missingLocally = remoteCaptured
    .filter(
      (row) => !input.localPayments.some((local) => local.razorpayPaymentId === row.id),
    )
    .map((row) => row.id);
  const missingAtRazorpay = input.localPayments
    .filter(
      (row) => !remoteCaptured.some((remote) => remote.id === row.razorpayPaymentId),
    )
    .map((row) => row.razorpayPaymentId);
  const amountMismatches = input.localPayments
    .filter((row) => {
      const remote = remoteCaptured.find((item) => item.id === row.razorpayPaymentId);
      return remote !== undefined && remote.amountPaise !== row.amountPaise;
    })
    .map((row) => row.razorpayPaymentId);
  const refundsMissingLocally = input.remoteRefunds
    .filter(
      (row) => !input.localRefunds.some((local) => local.razorpayRefundId === row.id),
    )
    .map((row) => row.id);
  const refundsMissingAtRazorpay = input.localRefunds
    .filter(
      (row) => !input.remoteRefunds.some((remote) => remote.id === row.razorpayRefundId),
    )
    .map((row) => row.razorpayRefundId);
  const refundAmountMismatches = input.localRefunds
    .filter((row) => {
      const remote = input.remoteRefunds.find((item) => item.id === row.razorpayRefundId);
      return remote !== undefined && remote.amountPaise !== row.amountPaise;
    })
    .map((row) => row.razorpayRefundId);
  return {
    missingLocally,
    missingAtRazorpay,
    amountMismatches,
    refundsMissingLocally,
    refundsMissingAtRazorpay,
    refundAmountMismatches,
  };
}

export function kolkataDayBounds(day: string): { from: Date; to: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new HttpError(400, "Date must be YYYY-MM-DD");
  }
  const from = new Date(`${day}T00:00:00+05:30`);
  if (Number.isNaN(from.getTime())) throw new HttpError(400, "Date must be YYYY-MM-DD");
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) };
}
