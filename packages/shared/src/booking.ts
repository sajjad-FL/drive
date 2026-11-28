import { z } from "zod";

/** Server-owned booking statuses. Only the booking state machine may change these. */
export const BOOKING_STATUSES = [
  "PAYMENT_PENDING",
  "REQUESTED",
  "CONFIRMED",
  "ON_TRIP",
  "RETURNED",
  "COMPLETED",
  "EXPIRED",
  "REJECTED",
  "CANCELLED",
  "NO_SHOW",
  "INCIDENT",
  "DISPUTED",
] as const;

export const bookingStatusSchema = z.enum(BOOKING_STATUSES);

export type BookingStatus = z.infer<typeof bookingStatusSchema>;
