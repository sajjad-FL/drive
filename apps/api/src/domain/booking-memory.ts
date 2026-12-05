import { randomBytes } from "node:crypto";
import { HttpError } from "../http/errors.js";
import { transitionBooking } from "./booking-status.js";
import type {
  BookableVehicle,
  BookingOps,
  BookingStore,
  LicenceView,
  PriceSettings,
  ShopPartner,
  ShopPickup,
  StoredBooking,
  StoredDispute,
  StoredHandover,
  StoredIncident,
  StoredLock,
  StoredReview,
} from "./booking-store.js";
import type { OwnedPaper } from "./availability.js";

type PaymentRow = {
  id: string;
  bookingId: string;
  amountPaise: number;
  status: "created" | "authorized" | "captured" | "failed";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  capturedAt?: Date;
};
type RefundRow = {
  id: string;
  bookingId: string;
  paymentId: string;
  amountPaise: number;
  reason: string;
  status: "pending" | "processed" | "failed";
  razorpayRefundId?: string;
  createdAt?: Date;
};

export class MemoryBookingStore implements BookingStore {
  vehicles: BookableVehicle[] = [];
  partners: ShopPartner[] = [];
  pickups: ShopPickup[] = [];
  papers: OwnedPaper[] = [];
  licences: LicenceView[] = [];
  bookings: StoredBooking[] = [];
  locks: StoredLock[] = [];
  payments: PaymentRow[] = [];
  refunds: RefundRow[] = [];
  handoverRows: StoredHandover[] = [];
  incidents: StoredIncident[] = [];
  disputes: StoredDispute[] = [];
  reviews: StoredReview[] = [];
  coupons: {
    code: string;
    customerId: string;
    amountPaise: number;
    reason: string;
    expiresAt: Date;
    sourceBookingId?: string;
  }[] = [];
  webhookEventIds: string[] = [];
  private seq = 0;

  constructor(public settings: PriceSettings) {}

  async transaction<T>(work: (ops: BookingOps) => Promise<T>): Promise<T> {
    const backup = {
      bookings: structuredClone(this.bookings),
      locks: structuredClone(this.locks),
      payments: structuredClone(this.payments),
      refunds: structuredClone(this.refunds),
      handoverRows: structuredClone(this.handoverRows),
      incidents: structuredClone(this.incidents),
      disputes: structuredClone(this.disputes),
      reviews: structuredClone(this.reviews),
      coupons: structuredClone(this.coupons),
      partners: structuredClone(this.partners),
    };
    try {
      return await work(this.ops());
    } catch (error) {
      this.bookings = backup.bookings;
      this.locks = backup.locks;
      this.payments = backup.payments;
      this.refunds = backup.refunds;
      this.handoverRows = backup.handoverRows;
      this.incidents = backup.incidents;
      this.disputes = backup.disputes;
      this.reviews = backup.reviews;
      this.coupons = backup.coupons;
      this.partners = backup.partners;
      throw error;
    }
  }

  private ops(): BookingOps {
    return {
      settings: async () => this.settings,
      saveSettings: async (next) => {
        Object.assign(this.settings, next, {
          documentWarnDays: [...next.documentWarnDays],
        });
      },
      adminSnapshot: async () => ({
        bookings: this.bookings,
        incidents: this.incidents,
        disputes: this.disputes,
        handovers: this.handoverRows,
        refunds: this.refunds.map((row) => ({
          id: row.id,
          bookingId: row.bookingId,
          amountPaise: row.amountPaise,
          reason: row.reason,
          status: row.status,
        })),
        coupons: this.coupons.map((row) => ({
          code: row.code,
          customerId: row.customerId,
          amountPaise: row.amountPaise,
          reason: row.reason,
          expiresAt: row.expiresAt,
          ...(row.sourceBookingId ? { sourceBookingId: row.sourceBookingId } : {}),
        })),
      }),
      vehicle: async (id) => this.vehicles.find((row) => row.id === id) ?? null,
      partner: async (id) => this.partners.find((row) => row.id === id) ?? null,
      pickup: async (id) => this.pickups.find((row) => row.id === id) ?? null,
      papers: async (vehicleId, partnerId) =>
        this.papers.filter(
          (paper) =>
            (paper.scope === "vehicle" && paper.ownerId === vehicleId) ||
            (paper.scope === "partner" && paper.ownerId === partnerId),
        ),
      licences: async (userId) => this.licences.filter((row) => row.userId === userId),
      occupancy: async (vehicleId) => ({
        bookings: this.bookings
          .filter((row) => row.vehicleId === vehicleId)
          .map((row) => ({
            id: row.id,
            status: row.status,
            pickupAt: row.pickupAt,
            returnAt: row.returnAt,
          })),
        locks: this.locks
          .filter((row) => row.vehicleId === vehicleId)
          .map((row) => ({
            bookingId: row.bookingId,
            purpose: row.purpose,
            from: row.from,
            to: row.to,
            expiresAt: row.expiresAt,
          })),
      }),
      expireHolds: async (vehicleId, now) => {
        for (const booking of this.bookings) {
          if (booking.vehicleId !== vehicleId || booking.status !== "PAYMENT_PENDING")
            continue;
          if (!booking.holdExpiresAt || booking.holdExpiresAt > now) continue;
          transitionBooking(booking, {
            to: "EXPIRED",
            actorId: booking.customerId,
            role: "system",
            reason: "Payment hold expired",
            at: now,
          });
          this.locks = this.locks.filter((lock) => lock.bookingId !== booking.id);
        }
      },
      touchVehicle: async () => undefined,
      booking: async (id) => this.bookings.find((row) => row.id === id) ?? null,
      bookingsForCustomer: async (customerId) =>
        this.bookings
          .filter((row) => row.customerId === customerId)
          .sort((a, b) => b.pickupAt.getTime() - a.pickupAt.getTime()),
      bookingsForPartner: async (partnerId) =>
        this.bookings
          .filter((row) => row.partnerId === partnerId)
          .sort((a, b) => a.pickupAt.getTime() - b.pickupAt.getTime()),
      insertBooking: async (booking) => {
        const saved: StoredBooking = { ...booking, id: this.nextId("bk") };
        this.bookings.push(saved);
        return saved;
      },
      saveBooking: async (booking) => {
        const index = this.bookings.findIndex((row) => row.id === booking.id);
        if (index === -1) throw new HttpError(404, "Booking not found");
        this.bookings[index] = booking;
      },
      insertLock: async (lock) => {
        const clash = this.locks.some(
          (row) =>
            row.vehicleId === lock.vehicleId &&
            row.from.getTime() === lock.from.getTime() &&
            row.to.getTime() === lock.to.getTime(),
        );
        if (clash) throw new HttpError(409, "That time is no longer available");
        this.locks.push({ ...lock, id: this.nextId("lock") });
      },
      locksForBooking: async (bookingId) =>
        this.locks.filter((row) => row.bookingId === bookingId),
      saveLock: async (lock) => {
        const index = this.locks.findIndex((row) => row.id === lock.id);
        if (index === -1) throw new HttpError(404, "Booking not found");
        this.locks[index] = lock;
      },
      deleteLocks: async (bookingId) => {
        this.locks = this.locks.filter((row) => row.bookingId !== bookingId);
      },
      insertPayment: async (input) => {
        this.payments.push({ ...input, id: this.nextId("pay"), status: "created" });
      },
      insertRefund: async (input) => {
        const payment = input.paymentId
          ? this.payments.find((row) => row.id === input.paymentId)
          : this.payments.find((row) => row.bookingId === input.bookingId);
        if (!payment) throw new HttpError(404, "Booking not found");
        this.refunds.push({
          id: this.nextId("refund"),
          bookingId: input.bookingId,
          paymentId: payment.id,
          amountPaise: input.amountPaise,
          reason: input.reason,
          status: "pending",
          createdAt: new Date(),
        });
      },
      refundedPaise: async (bookingId) =>
        this.refunds
          .filter((row) => row.bookingId === bookingId && row.status !== "failed")
          .reduce((sum, row) => sum + row.amountPaise, 0),
      warnPartner: async (partnerId) => {
        const partner = this.partners.find((row) => row.id === partnerId);
        if (!partner) throw new HttpError(404, "Booking not found");
        partner.warningCount = (partner.warningCount ?? 0) + 1;
        return partner.warningCount;
      },
      insertCoupon: async (input) => {
        if (this.coupons.some((row) => row.code === input.code)) {
          throw new HttpError(409, "That coupon already exists");
        }
        this.coupons.push({ ...input });
      },
      pendingIncident: async (bookingId, kind) =>
        this.incidents.find(
          (row) =>
            row.bookingId === bookingId &&
            row.outcome === "pending" &&
            (kind === undefined || row.kind === kind),
        ) ?? null,
      insertIncident: async (incident) => {
        const saved: StoredIncident = { ...incident, id: this.nextId("incident") };
        this.incidents.push(saved);
        return saved;
      },
      saveIncident: async (incident) => {
        const index = this.incidents.findIndex((row) => row.id === incident.id);
        if (index === -1) throw new HttpError(404, "Booking not found");
        this.incidents[index] = incident;
      },
      openDispute: async (bookingId) =>
        this.disputes.find(
          (row) => row.bookingId === bookingId && row.status === "open",
        ) ?? null,
      insertDispute: async (dispute) => {
        const saved: StoredDispute = { ...dispute, id: this.nextId("dispute") };
        this.disputes.push(saved);
        return saved;
      },
      saveDispute: async (dispute) => {
        const index = this.disputes.findIndex((row) => row.id === dispute.id);
        if (index === -1) throw new HttpError(404, "Booking not found");
        this.disputes[index] = dispute;
      },
      insertReview: async (review) => {
        if (this.reviews.some((row) => row.bookingId === review.bookingId)) {
          throw new HttpError(409, "This booking already has a review");
        }
        this.reviews.push({ ...review, id: this.nextId("review") });
      },
      reviewsForPartner: async (partnerId) =>
        this.reviews.filter((row) => row.partnerId === partnerId),
      reviewForBooking: async (bookingId) =>
        this.reviews.find((row) => row.bookingId === bookingId) ?? null,
      handovers: async (bookingId) =>
        this.handoverRows.filter((row) => row.bookingId === bookingId),
      insertHandover: async (handover) => {
        if (
          this.handoverRows.some(
            (row) => row.bookingId === handover.bookingId && row.kind === handover.kind,
          )
        ) {
          throw new HttpError(409, "That handover is already recorded");
        }
        const saved: StoredHandover = { ...handover, id: this.nextId("handover") };
        this.handoverRows.push(saved);
        return saved;
      },
    };
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    if (prefix === "bk") return randomBytes(12).toString("hex");
    return `${prefix}_${this.seq}`;
  }
}
