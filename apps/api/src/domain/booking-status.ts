import { BOOKING_STATUSES, type BookingStatus, type Role } from "@drivekhom/shared";
import { HttpError } from "../http/errors.js";

export type BookingActorRole = Role | "system";

/** A booking in one of these statuses does not block account deletion or ID retention. */
export const CLOSED_ACCOUNT_STATUSES = [
  "COMPLETED",
  "EXPIRED",
  "REJECTED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export type StatusEvent = {
  from: BookingStatus | null;
  to: BookingStatus;
  actorId: string;
  at: Date;
  reason: string;
};

export type BookingState = {
  status: BookingStatus;
  statusHistory: StatusEvent[];
  $locals?: { statusWrite?: boolean };
};

const MOVES: Record<
  BookingStatus,
  Partial<Record<BookingStatus, readonly BookingActorRole[]>>
> = {
  PAYMENT_PENDING: {
    REQUESTED: ["system"],
    EXPIRED: ["system"],
    CANCELLED: ["customer"],
  },
  REQUESTED: {
    CONFIRMED: ["partner"],
    REJECTED: ["partner"],
    EXPIRED: ["system"],
    CANCELLED: ["customer"],
  },
  CONFIRMED: {
    ON_TRIP: ["partner"],
    CANCELLED: ["customer", "partner"],
    NO_SHOW: ["system"],
  },
  ON_TRIP: {
    RETURNED: ["partner"],
    INCIDENT: ["customer", "partner"],
  },
  RETURNED: {
    COMPLETED: ["customer"],
    DISPUTED: ["customer", "partner"],
  },
  INCIDENT: {
    ON_TRIP: ["partner"],
    CANCELLED: ["admin", "partner"],
    DISPUTED: ["customer", "partner", "admin"],
  },
  DISPUTED: {
    COMPLETED: ["admin"],
    CANCELLED: ["admin"],
  },
  COMPLETED: {
    DISPUTED: ["customer"],
  },
  EXPIRED: {},
  REJECTED: {},
  CANCELLED: {},
  NO_SHOW: {},
};

export type TransitionInput = {
  to: BookingStatus;
  actorId: string;
  role: BookingActorRole;
  reason: string;
  at?: Date;
};

/** The only way to change a booking's status. Records who, when, and why. */
export function transitionBooking(booking: BookingState, input: TransitionInput): void {
  if (!BOOKING_STATUSES.includes(input.to)) {
    throw new Error(`Unknown booking status: ${input.to}`);
  }
  const reason = input.reason.trim();
  if (reason === "") throw new Error("A status change needs a reason");
  if (input.actorId.trim() === "") throw new Error("A status change needs an actor");

  const allowed = MOVES[booking.status][input.to];
  if (!allowed) {
    throw new HttpError(
      409,
      `Cannot move a booking from ${booking.status} to ${input.to}`,
    );
  }
  if (!allowed.includes(input.role)) {
    throw new HttpError(
      403,
      `A ${input.role} cannot move a booking from ${booking.status} to ${input.to}`,
    );
  }

  if (booking.$locals) booking.$locals.statusWrite = true;
  const from = booking.status;
  booking.status = input.to;
  booking.statusHistory.push({
    from,
    to: input.to,
    actorId: input.actorId,
    at: input.at ?? new Date(),
    reason,
  });
}

export function startBooking(
  booking: BookingState,
  input: { actorId: string; role: BookingActorRole; reason: string; at?: Date },
): void {
  if (input.role !== "customer") {
    throw new HttpError(403, "Only a customer can start a booking");
  }
  if (booking.statusHistory.length > 0) throw new Error("Booking already started");
  const reason = input.reason.trim();
  if (reason === "") throw new Error("A status change needs a reason");
  if (booking.$locals) booking.$locals.statusWrite = true;
  booking.status = "PAYMENT_PENDING";
  booking.statusHistory.push({
    from: null,
    to: "PAYMENT_PENDING",
    actorId: input.actorId,
    at: input.at ?? new Date(),
    reason,
  });
}

export function assertBookingStatusWrite(booking: {
  isNew: boolean;
  status: BookingStatus;
  statusHistory: ReadonlyArray<{ to: BookingStatus }>;
  $locals?: { statusWrite?: boolean };
  isModified(path: string): boolean;
}): void {
  const last = booking.statusHistory.at(-1);
  if (!last || last.to !== booking.status) {
    throw new Error("Status history must end at the current status");
  }
  if (booking.isNew) {
    if (booking.status !== "PAYMENT_PENDING") {
      throw new Error("New bookings start at PAYMENT_PENDING");
    }
    return;
  }
  if (booking.$locals?.statusWrite) return;
  if (booking.isModified("status") || booking.isModified("statusHistory")) {
    throw new Error("Booking status changes go through transitionBooking");
  }
}
