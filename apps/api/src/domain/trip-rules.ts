import { HttpError } from "../http/errors.js";

const HOUR_MS = 60 * 60 * 1000;

/** Booking-fee refund for a customer cancel. The hours and the keep rate come from Settings. */
export function cancelRefundPaise(input: {
  feePaise: number;
  pickupAt: Date;
  now: Date;
  fullRefundCancelHours: number;
  lateCancelKeepFeeBps: number;
}): number {
  const full =
    input.pickupAt.getTime() - input.now.getTime() >=
    input.fullRefundCancelHours * HOUR_MS;
  if (full) return input.feePaise;
  const kept = Math.round((input.feePaise * input.lateCancelKeepFeeBps) / 10_000);
  return input.feePaise - kept;
}

/** Online fee for a longer trip, from the locked quote before and after. */
export function extensionFeePaise(currentFeePaise: number, nextFeePaise: number): number {
  const extra = nextFeePaise - currentFeePaise;
  if (!Number.isInteger(extra) || extra < 0) {
    throw new HttpError(409, "That extension does not add rent");
  }
  return extra;
}

/** Straight share of the locked fee and partner balance for time after a breakdown. */
export function unusedTimePaise(input: {
  pickupAt: Date;
  returnAt: Date;
  stoppedAt: Date;
  bookingFeePaise: number;
  partnerPayablePaise: number;
}): { feePaise: number; partnerPaise: number } {
  const total = input.returnAt.getTime() - input.pickupAt.getTime();
  if (total <= 0) return { feePaise: 0, partnerPaise: 0 };
  const unused = Math.min(
    total,
    Math.max(0, input.returnAt.getTime() - input.stoppedAt.getTime()),
  );
  return {
    feePaise: Math.round((input.bookingFeePaise * unused) / total),
    partnerPaise: Math.round((input.partnerPayablePaise * unused) / total),
  };
}
