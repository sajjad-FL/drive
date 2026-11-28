import type { BookingStatus } from "@drivekhom/shared";
import { Partner, User } from "../models/identity.js";
import type { StatusEvent } from "./booking-status.js";
import type { BookingOps, BookingStore, StoredBooking } from "./booking-store.js";
import type { Notifier, Notice, TemplateName } from "./notifier.js";

const TITLES: Record<BookingStatus, string> = {
  PAYMENT_PENDING: "Waiting for the booking fee",
  REQUESTED: "New request",
  CONFIRMED: "Booking confirmed",
  ON_TRIP: "Trip started",
  RETURNED: "Vehicle returned",
  COMPLETED: "Trip complete",
  EXPIRED: "Booking expired",
  REJECTED: "Request rejected",
  CANCELLED: "Booking cancelled",
  NO_SHOW: "No-show",
  INCIDENT: "Incident",
  DISPUTED: "Bill disputed",
};

// ponytail: these three already send their own push (refund, no-show, SOS location).
const ALREADY_SENT = new Set(["Partner did not answer", "No handover", "SOS"]);

export function eventNotice(status: BookingStatus, reason: string): Notice {
  return { title: TITLES[status], body: reason };
}

export function shouldAnnounce(reason: string): boolean {
  return !ALREADY_SENT.has(reason);
}

/** Customer always. The shop hears a request, not an unpaid hold. */
export function alertRoles(event: StatusEvent): ("customer" | "partner")[] {
  if (event.to === "PAYMENT_PENDING") return ["customer"];
  if (
    event.from === "PAYMENT_PENDING" &&
    (event.to === "EXPIRED" || event.to === "CANCELLED")
  ) {
    return ["customer"];
  }
  return ["customer", "partner"];
}

export function bookingScreen(
  role: "customer" | "partner" | "admin",
  status: BookingStatus,
  bookingId: string,
): string {
  if (role === "customer") return `/bookings/${bookingId}`;
  if (role === "partner" && status === "CONFIRMED")
    return `/partner/handover/${bookingId}`;
  if (role === "partner" && status === "ON_TRIP") return `/partner/return/${bookingId}`;
  return "/";
}

export function templateScreen(
  role: "customer" | "partner" | "admin",
  template: Exclude<TemplateName, "booking_event">,
  bookingId: string,
): string {
  if (template === "request_expired") return bookingScreen(role, "EXPIRED", bookingId);
  if (template === "no_show") return bookingScreen(role, "NO_SHOW", bookingId);
  if (template === "late_return" || template === "late_return_next") {
    return bookingScreen(role, "ON_TRIP", bookingId);
  }
  if (template === "sos" || template === "ready_unanswered") {
    return bookingScreen(role, "INCIDENT", bookingId);
  }
  return bookingScreen(role, "CONFIRMED", bookingId);
}

export async function announceBooking(
  notifier: Notifier,
  booking: StoredBooking,
  event: StatusEvent,
): Promise<void> {
  if (!shouldAnnounce(event.reason)) return;
  const notice = eventNotice(event.to, event.reason);
  const eventKey = `${event.to}:${event.at.toISOString()}`;
  for (const role of alertRoles(event)) {
    const userId =
      role === "customer" ? booking.customerId : await partnerUserId(booking);
    if (!userId) continue;
    const user = await User.findById(userId).select("expoPushToken").lean();
    const token = user?.expoPushToken ?? undefined;
    if (!token) continue;
    try {
      await notifier.send({
        userId,
        pushToken: token,
        template: "booking_event",
        bookingId: booking.id,
        when: "",
        notice,
        path: bookingScreen(role, event.to, booking.id),
        eventKey,
      });
    } catch {
      // The booking is already committed. A failed push is dropped.
    }
  }
}

async function partnerUserId(booking: StoredBooking): Promise<string | null> {
  const shop = await Partner.findById(booking.partnerId).select("userId").lean();
  return shop ? String(shop.userId) : null;
}

/**
 * Notifies after the transaction resolves, so a rollback sends nothing.
 * ponytail: withTransaction can retry the callback; the batch is cleared each attempt.
 */
export function watchBookings<T extends BookingStore>(
  store: T,
  onEvent: (booking: StoredBooking, event: StatusEvent) => Promise<void>,
): T {
  return {
    ...store,
    transaction(run) {
      const fresh: { booking: StoredBooking; event: StatusEvent }[] = [];
      const seen = new Map<string, number>();
      return store
        .transaction(async (ops) => {
          fresh.length = 0;
          seen.clear();
          return run(watching(ops, fresh, seen));
        })
        .then(async (result) => {
          for (const item of fresh) {
            try {
              await onEvent(item.booking, item.event);
            } catch {
              // The booking is already committed. A failed push is dropped.
            }
          }
          return result;
        });
    },
  };
}

function watching(
  ops: BookingOps,
  fresh: { booking: StoredBooking; event: StatusEvent }[],
  seen: Map<string, number>,
): BookingOps {
  return {
    ...ops,
    async insertBooking(draft) {
      const saved = await ops.insertBooking(draft);
      seen.set(saved.id, saved.statusHistory.length);
      for (const event of saved.statusHistory) fresh.push({ booking: saved, event });
      return saved;
    },
    async saveBooking(booking) {
      let before = seen.get(booking.id);
      if (before === undefined) {
        const current = await ops.booking(booking.id);
        before = current?.statusHistory.length ?? 0;
      }
      await ops.saveBooking(booking);
      for (const event of booking.statusHistory.slice(before)) {
        fresh.push({ booking, event });
      }
      seen.set(booking.id, booking.statusHistory.length);
    },
  };
}
