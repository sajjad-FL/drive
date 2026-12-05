import type { Actor } from "../auth/service.js";
import { randomBytes } from "node:crypto";
import { HttpError } from "../http/errors.js";
import { assertShopOpen } from "./shop-hours.js";
import { isAvailable, passesSafety } from "./availability.js";
import {
  CLOSED_ACCOUNT_STATUSES,
  startBooking,
  transitionBooking,
} from "./booking-status.js";
import { calendarDay } from "./expiry.js";
import { paymentHoldExpiresAt } from "./money.js";
import { distanceMetres, halfDayPrice, quotePrice, type PriceQuote } from "./price.js";
import {
  adminReports,
  isTodayPickup,
  isTodayReturn,
  kolkataDay,
  onKolkataDay,
} from "./admin-reports.js";
import type {
  BookingOps,
  BookingStore,
  BookingView,
  PriceSettings,
  PriceSnapshot,
  ShopHour,
  StoredBooking,
} from "./booking-store.js";

export type CustomerBooking = BookingView & {
  vehicleId: string;
  partnerId: string;
  dateChangesUsed: number;
  pendingFeePaise?: number;
  /** The customer's review once sent. Only on the customer's own booking. */
  review?: { rating: number; comment: string } | null;
  history: { from: string | null; to: string; at: Date; reason: string }[];
};

export type BookingRequest = {
  vehicleId: string;
  pickupAt: Date;
  returnAt: Date;
  delivery?: { latitude: number; longitude: number };
};

const STARTED = "Customer started payment";

export type BookingOptions = {
  /**
   * False while Dwijo takes no payments: a booking has no fee and goes straight
   * to the dealer as a request. The dealer calls the customer to agree the
   * money and any advance. True keeps the Razorpay booking-fee flow.
   */
  collectFee?: boolean;
};

export function createBookingService(store: BookingStore, options: BookingOptions = {}) {
  const collectFee = options.collectFee ?? true;
  return {
    /** True when bookings wait for a booking fee before reaching the dealer. */
    collectsFee: collectFee,

    quote(actor: Actor, input: BookingRequest, now = new Date()): Promise<PriceQuote> {
      return store.transaction(async (ops) => {
        const prepared = await prepare(ops, actor, input, now, false, collectFee);
        return prepared.price;
      });
    },

    create(actor: Actor, input: BookingRequest, now = new Date()): Promise<BookingView> {
      return store.transaction(async (ops) => {
        const prepared = await prepare(ops, actor, input, now, true, collectFee);
        if (!prepared.booking) throw new HttpError(500, "Booking was not saved");
        if (!collectFee) {
          await sendToPartner(ops, prepared.booking, now, "Booking request sent");
        }
        return view(prepared.booking, prepared.price);
      });
    },

    read(bookingId: string): Promise<(BookingView & { customerId: string }) | null> {
      return store.transaction(async (ops) => {
        const booking = await ops.booking(bookingId);
        if (!booking) return null;
        return { ...view(booking, quoteFrom(booking)), customerId: booking.customerId };
      });
    },

    listMine(actor: Actor): Promise<CustomerBooking[]> {
      if (actor.role !== "customer") throw new HttpError(403, "Forbidden");
      return store.transaction(async (ops) => {
        const rows = await ops.bookingsForCustomer(actor.userId);
        return rows.map(present);
      });
    },

    hasOpenBooking(customerId: string, partnerId: string | null) {
      const closed = new Set<string>(CLOSED_ACCOUNT_STATUSES);
      return store.transaction(async (ops) => {
        const customerRows = await ops.bookingsForCustomer(customerId);
        if (customerRows.some((row) => !closed.has(row.status))) return true;
        if (!partnerId) return false;
        const partnerRows = await ops.bookingsForPartner(partnerId);
        return partnerRows.some((row) => !closed.has(row.status));
      });
    },

    queueFor(actor: Actor, partnerId: string) {
      return store.transaction(async (ops) => {
        if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
        const partner = await ops.partner(partnerId);
        if (!partner || partner.userId !== actor.userId) {
          throw new HttpError(403, "Forbidden");
        }
        const [rows, reviews, settings] = await Promise.all([
          ops.bookingsForPartner(partnerId),
          ops.reviewsForPartner(partnerId),
          ops.settings(),
        ]);
        return {
          bookings: rows.map((row) => ({ ...present(row), customerId: row.customerId })),
          reviews: reviews.map((review) => ({
            rating: review.rating,
            comment: review.comment,
            vehicleId: review.vehicleId,
          })),
          handoverPhotoMin: settings.handoverPhotoMin,
          documentWarnDays: [...settings.documentWarnDays],
        };
      });
    },

    saveSettings(actor: Actor, next: PriceSettings) {
      return store.transaction(async (ops) => {
        if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
        assertSettings(next);
        await ops.saveSettings({ ...next, documentWarnDays: [...next.documentWarnDays] });
      });
    },

    issueCoupon(
      actor: Actor,
      input: {
        customerId: string;
        amountPaise: number;
        reason: string;
        expiresAt: Date;
      },
    ) {
      return store.transaction(async (ops) => {
        if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
        const reason = input.reason.trim();
        if (input.customerId.trim() === "" || reason === "") {
          throw new HttpError(400, "Add the customer and a reason");
        }
        if (!Number.isInteger(input.amountPaise) || input.amountPaise < 1) {
          throw new HttpError(400, "Enter the coupon amount");
        }
        if (Number.isNaN(input.expiresAt.getTime())) {
          throw new HttpError(400, "Add an expiry date");
        }
        const code = `DK${randomBytes(4).toString("hex").toUpperCase()}`;
        await ops.insertCoupon({
          customerId: input.customerId.trim(),
          amountPaise: input.amountPaise,
          reason,
          expiresAt: input.expiresAt,
          code,
        });
        return { code, amountPaise: input.amountPaise };
      });
    },

    adminBoard(actor: Actor, now = new Date()) {
      return store.transaction(async (ops) => {
        if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
        const [snap, settings] = await Promise.all([ops.adminSnapshot(), ops.settings()]);
        const day = kolkataDay(now);
        return {
          bookings: snap.bookings.map((booking) => ({
            id: booking.id,
            status: booking.status,
            customerId: booking.customerId,
            partnerId: booking.partnerId,
            vehicleId: booking.vehicleId,
            pickupAt: booking.pickupAt,
            returnAt: booking.returnAt,
            acceptBy: booking.acceptBy,
            bookingFeePaise: booking.priceSnapshot.bookingFeePaise,
            partnerPayablePaise: booking.priceSnapshot.partnerPayablePaise,
            history: booking.statusHistory.map((event) => ({
              from: event.from,
              to: event.to,
              actorId: event.actorId,
              at: event.at,
              reason: event.reason,
            })),
          })),
          todayPickupIds: snap.bookings
            .filter(
              (booking) =>
                isTodayPickup(booking.status) && onKolkataDay(booking.pickupAt, day),
            )
            .map((booking) => booking.id),
          todayReturnIds: snap.bookings
            .filter(
              (booking) =>
                isTodayReturn(booking.status) && onKolkataDay(booking.returnAt, day),
            )
            .map((booking) => booking.id),
          incidents: snap.incidents.map((incident) => ({
            id: incident.id,
            bookingId: incident.bookingId,
            kind: incident.kind,
            at: incident.at,
            notes: incident.notes,
            outcome: incident.outcome,
            photoKey: incident.photoKey,
          })),
          disputes: snap.disputes.map((dispute) => ({
            id: dispute.id,
            bookingId: dispute.bookingId,
            reason: dispute.reason,
            status: dispute.status,
            resolution: dispute.resolution,
            refundPaise: dispute.refundPaise,
            evidenceKeys: dispute.evidenceKeys,
          })),
          handovers: snap.handovers.map((handover) => ({
            bookingId: handover.bookingId,
            kind: handover.kind,
            photoKeys: handover.photoKeys,
            damageKeys: handover.damage.flatMap((item) => item.photoKeys),
          })),
          refunds: snap.refunds,
          coupons: snap.coupons,
          settings,
          reports: adminReports(
            snap.bookings.map((booking) => ({
              id: booking.id,
              status: booking.status,
              vehicleId: booking.vehicleId,
              bookingFeePaise: booking.priceSnapshot.bookingFeePaise,
              pickupAt: booking.pickupAt,
              returnAt: booking.returnAt,
            })),
          ),
        };
      });
    },

    openFor(actor: Actor, bookingId: string): Promise<CustomerBooking> {
      return store.transaction(async (ops) => {
        const booking = await ops.booking(bookingId);
        if (!booking) throw new HttpError(404, "Booking not found");
        if (actor.role === "admin") return present(booking);
        if (actor.role === "customer") {
          if (booking.customerId !== actor.userId) throw new HttpError(403, "Forbidden");
          const review = await ops.reviewForBooking(booking.id);
          return {
            ...present(booking),
            review: review ? { rating: review.rating, comment: review.comment } : null,
          };
        }
        if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
        const partner = await ops.partner(booking.partnerId);
        if (!partner || partner.userId !== actor.userId) {
          throw new HttpError(403, "Forbidden");
        }
        return present(booking);
      });
    },

    /** Server-only. A confirmed booking fee calls this. A second call leaves the booking as it is. */
    markFeeCaptured(bookingId: string, now = new Date()): Promise<BookingView> {
      return store.transaction(async (ops) => {
        const booking = await requiredBooking(ops, bookingId);
        if (booking.status !== "PAYMENT_PENDING")
          return view(booking, quoteFrom(booking));
        await sendToPartner(ops, booking, now, "Booking fee captured");
        return view(booking, quoteFrom(booking));
      });
    },

    /** Releases a payment hold that was not captured in time. */
    expireUnpaid(bookingId: string, now = new Date()): Promise<BookingView> {
      return store.transaction(async (ops) => {
        const booking = await requiredBooking(ops, bookingId);
        if (booking.status !== "PAYMENT_PENDING")
          return view(booking, quoteFrom(booking));
        transitionBooking(booking, {
          to: "EXPIRED",
          actorId: booking.customerId,
          role: "system",
          reason: "Payment hold expired",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        return view(booking, quoteFrom(booking));
      });
    },

    /** Partner missed the accept window. The window already includes shop hours. */
    expireUnanswered(bookingId: string, now = new Date()): Promise<BookingView> {
      return store.transaction(async (ops) => {
        const booking = await requiredBooking(ops, bookingId);
        if (booking.status !== "REQUESTED") return view(booking, quoteFrom(booking));
        if (!booking.acceptBy || booking.acceptBy.getTime() > now.getTime()) {
          return view(booking, quoteFrom(booking));
        }
        transitionBooking(booking, {
          to: "EXPIRED",
          actorId: booking.customerId,
          role: "system",
          reason: "Partner did not answer",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        if (booking.priceSnapshot.bookingFeePaise > 0) {
          await ops.insertRefund({
            bookingId: booking.id,
            amountPaise: booking.priceSnapshot.bookingFeePaise,
            reason: "Partner did not answer",
          });
        }
        return view(booking, quoteFrom(booking));
      });
    },

    /** No handover within the stored no-show window. The fee stays with Dwijo. */
    markNoShow(bookingId: string, now = new Date()): Promise<BookingView> {
      return store.transaction(async (ops) => {
        const booking = await requiredBooking(ops, bookingId);
        if (booking.status !== "CONFIRMED") return view(booking, quoteFrom(booking));
        const settings = await ops.settings();
        const due = booking.pickupAt.getTime() + settings.noShowAfterHours * 60 * 60_000;
        if (now.getTime() < due) return view(booking, quoteFrom(booking));
        transitionBooking(booking, {
          to: "NO_SHOW",
          actorId: booking.customerId,
          role: "system",
          reason: "No handover",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        return view(booking, quoteFrom(booking));
      });
    },

    confirmReady(
      actor: Actor,
      bookingId: string,
      now = new Date(),
    ): Promise<BookingView> {
      return store.transaction(async (ops) => {
        if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
        const booking = await requiredBooking(ops, bookingId);
        const partner = await ops.partner(booking.partnerId);
        if (!partner || partner.userId !== actor.userId)
          throw new HttpError(403, "Forbidden");
        if (booking.status !== "CONFIRMED") {
          throw new HttpError(409, "Confirm the vehicle once you have accepted");
        }
        booking.readyConfirmedAt ??= now;
        await ops.saveBooking(booking);
        return view(booking, quoteFrom(booking));
      });
    },

    accept(
      actor: Actor,
      bookingId: string,
      now = new Date(),
      reason = "Partner accepted",
    ): Promise<BookingView> {
      return decide(store, actor, bookingId, now, "CONFIRMED", reason);
    },

    reject(
      actor: Actor,
      bookingId: string,
      reason: string,
      now = new Date(),
    ): Promise<BookingView> {
      return decide(store, actor, bookingId, now, "REJECTED", reason);
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;

/**
 * Partner accept window. While the shop is closed the stored minutes start at opening,
 * in Asia/Kolkata wall time.
 */
export function acceptDeadline(
  now: Date,
  acceptMinutes: number,
  hours: readonly ShopHour[],
): Date {
  if (!Number.isInteger(acceptMinutes) || acceptMinutes < 0) {
    throw new Error("Accept minutes must be a whole number");
  }
  const start = timerStart(now, hours);
  return new Date(start.getTime() + acceptMinutes * 60_000);
}

/** Moves a held booking to the dealer's requests and keeps the vehicle held until the return. */
async function sendToPartner(
  ops: BookingOps,
  booking: StoredBooking,
  now: Date,
  reason: string,
): Promise<void> {
  const [pickup, settings] = await Promise.all([
    ops.pickup(booking.pickupPointId),
    ops.settings(),
  ]);
  if (!pickup) throw new HttpError(404, "Booking not found");
  transitionBooking(booking, {
    to: "REQUESTED",
    actorId: booking.customerId,
    role: "system",
    reason,
    at: now,
  });
  booking.acceptBy = acceptDeadline(now, settings.partnerAcceptMinutes, pickup.openingHours);
  await ops.saveBooking(booking);
  for (const lock of await ops.locksForBooking(booking.id)) {
    lock.expiresAt = booking.returnAt;
    await ops.saveLock(lock);
  }
}

async function prepare(
  ops: BookingOps,
  actor: Actor,
  input: BookingRequest,
  now: Date,
  takeLock: boolean,
  collectFee = true,
): Promise<{ price: PriceQuote; booking?: StoredBooking }> {
  if (actor.role !== "customer") throw new HttpError(403, "Forbidden");
  if (input.returnAt <= input.pickupAt) {
    throw new HttpError(400, "Return must be after pickup");
  }
  const stored = await ops.settings();
  // With no fee, everything is paid to the dealer, as the dealer and customer agree.
  const settings = collectFee ? stored : { ...stored, bookingFeeBps: 0 };
  const vehicle = await ops.vehicle(input.vehicleId);
  if (!vehicle || (vehicle.type === "car" && !settings.carsEnabled)) {
    throw new HttpError(404, "That vehicle is not available");
  }
  const [partner, pickup, papers] = await Promise.all([
    ops.partner(vehicle.partnerId),
    ops.pickup(vehicle.pickupPointId),
    ops.papers(vehicle.id, vehicle.partnerId),
  ]);
  if (!partner || !pickup || pickup.partnerId !== vehicle.partnerId) {
    throw new HttpError(404, "That vehicle is not available");
  }
  assertShopOpen(input, pickup.openingHours);
  const safe = passesSafety({
    listed: vehicle.listed,
    vehicleStatus: vehicle.status,
    partnerStatus: partner.verificationStatus,
    returnAt: input.returnAt,
    vehiclePapers: papers.filter((paper) => paper.scope === "vehicle"),
    partnerPapers: papers.filter((paper) => paper.scope === "partner"),
  });
  if (!safe) throw new HttpError(404, "That vehicle is not available");
  // The dealer checks the customer's original driving licence at pickup.

  if (takeLock) await ops.touchVehicle(vehicle.id);
  await ops.expireHolds(vehicle.id, now);
  const occupancy = await ops.occupancy(vehicle.id);
  if (
    !isAvailable({
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      gapMinutes: settings.bookingGapMinutes,
      now,
      bookings: occupancy.bookings,
      locks: occupancy.locks,
    })
  ) {
    throw new HttpError(409, "That time is no longer available");
  }

  const metres = input.delivery ? distanceMetres(pickup, input.delivery) : 0;
  const price = quotePrice({
    pickupAt: input.pickupAt,
    returnAt: input.returnAt,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    pricePerHalfDayPaise: vehicle.pricePerHalfDayPaise,
    depositPaise: vehicle.depositPaise,
    distanceMetres: metres,
    bookingFeeBps: settings.bookingFeeBps,
    deliveryFeePerKmPaise: settings.deliveryFeePerKmPaise,
  });
  if (!takeLock) return { price };

  const snapshot = snapshotFrom(
    price,
    vehicle,
    settings.bookingFeeBps,
    settings.deliveryFeePerKmPaise,
  );
  const draft: Omit<StoredBooking, "id"> = {
    customerId: actor.userId,
    partnerId: vehicle.partnerId,
    vehicleId: vehicle.id,
    pickupPointId: vehicle.pickupPointId,
    status: "PAYMENT_PENDING",
    statusHistory: [],
    pickupAt: input.pickupAt,
    returnAt: input.returnAt,
    priceSnapshot: snapshot,
    holdExpiresAt: paymentHoldExpiresAt(now, settings.paymentHoldMinutes),
    dateChangesUsed: 0,
    $locals: {},
  };
  startBooking(draft, {
    actorId: actor.userId,
    role: "customer",
    reason: STARTED,
    at: now,
  });
  const booking = await ops.insertBooking(draft);
  await ops.insertLock({
    vehicleId: vehicle.id,
    bookingId: booking.id,
    from: input.pickupAt,
    to: input.returnAt,
    expiresAt: booking.holdExpiresAt ?? now,
    purpose: "payment_hold",
  });
  if (collectFee) {
    await ops.insertPayment({ bookingId: booking.id, amountPaise: price.bookingFeePaise });
  }
  return { price, booking };
}

async function decide(
  store: BookingStore,
  actor: Actor,
  bookingId: string,
  now: Date,
  to: "CONFIRMED" | "REJECTED",
  reason: string,
): Promise<BookingView> {
  if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
  return store.transaction(async (ops) => {
    const booking = await requiredBooking(ops, bookingId);
    const partner = await ops.partner(booking.partnerId);
    if (!partner || partner.userId !== actor.userId)
      throw new HttpError(403, "Forbidden");
    transitionBooking(booking, {
      to,
      actorId: actor.userId,
      role: "partner",
      reason,
      at: now,
    });
    await ops.saveBooking(booking);
    if (to === "CONFIRMED") {
      for (const lock of await ops.locksForBooking(booking.id)) {
        lock.purpose = "reserved";
        lock.expiresAt = booking.returnAt;
        await ops.saveLock(lock);
      }
    } else {
      await ops.deleteLocks(booking.id);
      // Nothing to refund when the booking had no fee.
      if (booking.priceSnapshot.bookingFeePaise > 0) {
        await ops.insertRefund({
          bookingId: booking.id,
          amountPaise: booking.priceSnapshot.bookingFeePaise,
          reason,
        });
      }
    }
    return view(booking, quoteFrom(booking));
  });
}

async function requiredBooking(ops: BookingOps, id: string): Promise<StoredBooking> {
  const booking = await ops.booking(id);
  if (!booking) throw new HttpError(404, "Booking not found");
  return booking;
}

function snapshotFrom(
  price: PriceQuote,
  vehicle: {
    pricePerHourPaise: number;
    pricePerDayPaise: number;
    pricePerWeekPaise: number;
    pricePerHalfDayPaise?: number;
    extraKmRatePaise: number;
    lateFeePerHourPaise: number;
    includedKmPerDay: number;
  },
  bookingFeeBps: number,
  deliveryFeePerKmPaise: number,
): PriceSnapshot {
  return {
    rentPaise: price.rentPaise,
    deliveryFeePaise: price.deliveryFeePaise,
    bookingFeePaise: price.bookingFeePaise,
    partnerPayablePaise: price.partnerPayablePaise,
    depositPaise: price.depositPaise,
    rentWeeks: price.rentWeeks,
    rentDays: price.rentDays,
    rentHours: price.rentHours,
    deliveryDistanceMetres: price.deliveryDistanceMetres,
    deliveryFeePerKmPaise,
    pricePerHourPaise: vehicle.pricePerHourPaise,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    pricePerWeekPaise: vehicle.pricePerWeekPaise,
    pricePerHalfDayPaise: halfDayPrice(vehicle),
    extraKmRatePaise: vehicle.extraKmRatePaise,
    lateFeePerHourPaise: vehicle.lateFeePerHourPaise,
    includedKmPerDay: vehicle.includedKmPerDay,
    bookingFeeBps,
    currency: "INR",
  };
}

function quoteFrom(booking: StoredBooking): PriceQuote {
  const snapshot = booking.priceSnapshot;
  return quotePrice({
    pickupAt: booking.pickupAt,
    returnAt: booking.returnAt,
    pricePerDayPaise: snapshot.pricePerDayPaise,
    pricePerHalfDayPaise: snapshot.pricePerHalfDayPaise,
    depositPaise: snapshot.depositPaise,
    distanceMetres: snapshot.deliveryDistanceMetres,
    bookingFeeBps: snapshot.bookingFeeBps,
    deliveryFeePerKmPaise: snapshot.deliveryFeePerKmPaise,
  });
}

function present(booking: StoredBooking): CustomerBooking {
  return {
    ...view(booking, quoteFrom(booking)),
    vehicleId: booking.vehicleId,
    partnerId: booking.partnerId,
    dateChangesUsed: booking.dateChangesUsed,
    pendingFeePaise: booking.pendingExtension?.feePaise,
    history: booking.statusHistory.map((event) => ({
      from: event.from,
      to: event.to,
      at: event.at,
      reason: event.reason,
    })),
  };
}

function view(booking: StoredBooking, price: PriceQuote): BookingView {
  return {
    id: booking.id,
    status: booking.status,
    holdExpiresAt: booking.holdExpiresAt,
    acceptBy: booking.acceptBy,
    readyConfirmedAt: booking.readyConfirmedAt,
    pickupAt: booking.pickupAt,
    returnAt: booking.returnAt,
    price,
  };
}

function timerStart(now: Date, hours: readonly ShopHour[]): Date {
  const clock = kolkataClock(now);
  const today = hours.find((row) => row.day === clock.day);
  if (today && !today.closed && today.opens && today.closes) {
    const opens = clockMinutes(today.opens);
    const closes = clockMinutes(today.closes);
    if (clock.minutes >= opens && clock.minutes < closes) return now;
    if (clock.minutes < opens) return atClock(now, 0, opens);
  }
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = (clock.day + ahead) % 7;
    const row = hours.find((hour) => hour.day === day);
    if (!row || row.closed || !row.opens) continue;
    return atClock(now, ahead, clockMinutes(row.opens));
  }
  return now;
}

function kolkataClock(instant: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return { day, minutes: (hour === 24 ? 0 : hour) * 60 + minute };
}

function atClock(base: Date, daysAhead: number, minuteOfDay: number): Date {
  const [year, month, day] = calendarDay(base).split("-").map(Number);
  const shifted = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + daysAhead));
  const date = shifted.toISOString().slice(0, 10);
  const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, "0");
  const mm = String(minuteOfDay % 60).padStart(2, "0");
  return new Date(`${date}T${hh}:${mm}:00+05:30`);
}

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function assertSettings(next: PriceSettings): void {
  const numbers = [
    next.bookingFeeBps,
    next.paymentHoldMinutes,
    next.partnerAcceptMinutes,
    next.bookingGapMinutes,
    next.fullRefundCancelHours,
    next.lateCancelKeepFeeBps,
    next.noShowAfterHours,
    next.freeDateChangeMinHours,
    next.freeDateChangeCount,
    next.breakdownCallMinutes,
    next.breakdownFixHours,
    next.deliveryFeePerKmPaise,
    next.pickupReminderHours,
    next.readyReplyMinutes,
    next.handoverPhotoMin,
    next.idDocumentRetentionDays,
  ];
  if (numbers.some((value) => !Number.isInteger(value) || value < 0)) {
    throw new HttpError(400, "Settings must be whole numbers");
  }
  if (next.bookingFeeBps > 10_000 || next.lateCancelKeepFeeBps > 10_000) {
    throw new HttpError(400, "Basis points cannot exceed 10000");
  }
  if (next.handoverPhotoMin < 1)
    throw new HttpError(400, "Handover needs at least one photo");
  if (
    !Array.isArray(next.documentWarnDays) ||
    next.documentWarnDays.length === 0 ||
    next.documentWarnDays.some((day) => !Number.isInteger(day) || day < 1)
  ) {
    throw new HttpError(400, "Add the document warning days");
  }
  if (typeof next.carsEnabled !== "boolean") {
    throw new HttpError(400, "Cars need a yes or no");
  }
}
