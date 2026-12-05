import { bookingStatusSchema, type BookingStatus } from "@drivekhom/shared";

export type PriceLine = { code: string; label: string; detail: string; paise: number };

export type TripPrice = {
  lines: PriceLine[];
  payNowPaise: number;
  payAtPickupPaise: number;
};

export type TripBooking = {
  id: string;
  status: BookingStatus;
  pickupAt: string;
  returnAt: string;
  vehicleId: string;
  dateChangesUsed: number;
  pendingFeePaise?: number;
  /** While PAYMENT_PENDING: the vehicle is held for the customer until this time. */
  holdExpiresAt?: string;
  /** While REQUESTED: the shop must accept by this time, or the fee is refunded. */
  acceptBy?: string;
  /** The customer's review once sent. The form is then shown read-only. */
  review: TripReview | null;
  price: TripPrice;
};

export type TripReview = { rating: number; comment: string };

export type CheckoutOrder = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
};

export type UploadTicket = {
  fileKey: string;
  uploadUrl: string;
  headers: { "Content-Type": string; "Content-Length": string };
};

export function statusLabel(status: BookingStatus): string {
  const labels: Record<BookingStatus, string> = {
    PAYMENT_PENDING: "Waiting for the booking fee",
    REQUESTED: "Waiting for the shop",
    CONFIRMED: "Confirmed",
    ON_TRIP: "On the trip",
    RETURNED: "Returned",
    COMPLETED: "Complete",
    EXPIRED: "Expired",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
    NO_SHOW: "No show",
    INCIDENT: "Incident",
    DISPUTED: "Disputed",
  };
  return labels[status];
}

export function readQuote(body: unknown): TripPrice | null {
  if (!isRecord(body)) return null;
  return readPrice(isRecord(body.price) ? body.price : body);
}

export function readBooking(body: unknown): TripBooking | null {
  if (!isRecord(body)) return null;
  const status = bookingStatusSchema.safeParse(body.status);
  const price = readPrice(body.price);
  if (
    !status.success ||
    !price ||
    typeof body.id !== "string" ||
    typeof body.pickupAt !== "string" ||
    typeof body.returnAt !== "string" ||
    typeof body.vehicleId !== "string"
  ) {
    return null;
  }
  return {
    id: body.id,
    status: status.data,
    pickupAt: body.pickupAt,
    returnAt: body.returnAt,
    vehicleId: body.vehicleId,
    dateChangesUsed: typeof body.dateChangesUsed === "number" ? body.dateChangesUsed : 0,
    pendingFeePaise:
      typeof body.pendingFeePaise === "number" ? body.pendingFeePaise : undefined,
    holdExpiresAt: typeof body.holdExpiresAt === "string" ? body.holdExpiresAt : undefined,
    acceptBy: typeof body.acceptBy === "string" ? body.acceptBy : undefined,
    review: readReview(body.review),
    price,
  };
}

export function readBookings(body: unknown): TripBooking[] | null {
  if (!isRecord(body) || !Array.isArray(body.bookings)) return null;
  const bookings: TripBooking[] = [];
  for (const row of body.bookings) {
    const booking = readBooking(row);
    if (!booking) return null;
    bookings.push(booking);
  }
  return bookings;
}

export function readOrder(body: unknown): CheckoutOrder | null {
  if (
    !isRecord(body) ||
    typeof body.keyId !== "string" ||
    typeof body.orderId !== "string" ||
    typeof body.amountPaise !== "number" ||
    body.currency !== "INR"
  ) {
    return null;
  }
  return {
    keyId: body.keyId,
    orderId: body.orderId,
    amountPaise: body.amountPaise,
    currency: "INR",
  };
}

export function readUpload(body: unknown): UploadTicket | null {
  if (
    !isRecord(body) ||
    typeof body.fileKey !== "string" ||
    typeof body.uploadUrl !== "string" ||
    !isRecord(body.headers) ||
    typeof body.headers["Content-Type"] !== "string" ||
    typeof body.headers["Content-Length"] !== "string"
  ) {
    return null;
  }
  return {
    fileKey: body.fileKey,
    uploadUrl: body.uploadUrl,
    headers: {
      "Content-Type": body.headers["Content-Type"],
      "Content-Length": body.headers["Content-Length"],
    },
  };
}

function readPrice(value: unknown): TripPrice | null {
  if (!isRecord(value) || !Array.isArray(value.lines)) return null;
  if (
    typeof value.payNowPaise !== "number" ||
    typeof value.payAtPickupPaise !== "number"
  ) {
    return null;
  }
  const lines: PriceLine[] = [];
  for (const line of value.lines) {
    if (
      !isRecord(line) ||
      typeof line.code !== "string" ||
      typeof line.label !== "string" ||
      typeof line.detail !== "string" ||
      typeof line.paise !== "number"
    ) {
      return null;
    }
    lines.push({
      code: line.code,
      label: line.label,
      detail: line.detail,
      paise: line.paise,
    });
  }
  return {
    lines,
    payNowPaise: value.payNowPaise,
    payAtPickupPaise: value.payAtPickupPaise,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readReview(value: unknown): TripReview | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as { rating?: unknown; comment?: unknown };
  if (typeof row.rating !== "number" || row.rating < 1 || row.rating > 5) return null;
  return { rating: row.rating, comment: typeof row.comment === "string" ? row.comment : "" };
}
