import { randomBytes } from "node:crypto";
import type { Actor } from "../auth/service.js";
import { HttpError } from "../http/errors.js";
import { assertShopOpen } from "./shop-hours.js";
import { User } from "../models/identity.js";
import { Partner } from "../models/identity.js";
import { isAvailable, passesSafety } from "./availability.js";
import { transitionBooking } from "./booking-status.js";
import type { HandoverPhotos } from "./handover.js";
import { templateScreen } from "./booking-alerts.js";
import type { Notifier } from "./notifier.js";
import { quotePrice, type PriceQuote } from "./price.js";
import { cancelRefundPaise, extensionFeePaise, unusedTimePaise } from "./trip-rules.js";
import type {
  BookingOps,
  BookingStore,
  StoredBooking,
  StoredIncident,
} from "./booking-store.js";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
// ponytail: partner-cancel coupons last a year. Add a setting if the life should change.
const COUPON_MS = 365 * 24 * HOUR_MS;

export type FeeCharge = (
  actor: Actor,
  bookingId: string,
  amountPaise: number,
) => Promise<{
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
}>;

export type TripAlerts = {
  shareSos(input: {
    bookingId: string;
    partnerId: string;
    location: string;
  }): Promise<void>;
};

export function createTripService(input: {
  store: BookingStore;
  photos: HandoverPhotos;
  alerts: TripAlerts;
  charge?: FeeCharge;
}) {
  return {
    async cancel(actor: Actor, bookingId: string, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedParty(ops, actor, bookingId);
        const settings = await ops.settings();
        const fee = booking.priceSnapshot.bookingFeePaise;
        let refundPaise = 0;
        let couponCode: string | undefined;
        if (actor.role === "partner") {
          await ops.warnPartner(booking.partnerId);
          // A booking with no fee has nothing to refund or make up for.
          if (fee > 0) {
            refundPaise = fee;
            const code = couponCodeFor();
            await ops.insertCoupon({
              code,
              customerId: booking.customerId,
              amountPaise: fee,
              reason: "Partner cancelled",
              expiresAt: new Date(now.getTime() + COUPON_MS),
              sourceBookingId: booking.id,
            });
            couponCode = code;
          }
        } else if (booking.status !== "PAYMENT_PENDING") {
          refundPaise = cancelRefundPaise({
            feePaise: fee,
            pickupAt: booking.pickupAt,
            now,
            fullRefundCancelHours: settings.fullRefundCancelHours,
            lateCancelKeepFeeBps: settings.lateCancelKeepFeeBps,
          });
        }
        transitionBooking(booking, {
          to: "CANCELLED",
          actorId: actor.userId,
          role: actor.role,
          reason: actor.role === "partner" ? "Partner cancelled" : "Customer cancelled",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        if (refundPaise > 0) {
          await ops.insertRefund({
            bookingId: booking.id,
            amountPaise: refundPaise,
            reason: actor.role === "partner" ? "Partner cancelled" : "Customer cancelled",
          });
        }
        return { status: booking.status, refundPaise, couponCode };
      });
    },

    async changeDates(
      actor: Actor,
      bookingId: string,
      next: { pickupAt: Date; returnAt: Date },
      now = new Date(),
    ) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedCustomer(ops, actor, bookingId);
        if (booking.status !== "REQUESTED" && booking.status !== "CONFIRMED") {
          throw new HttpError(409, "The date can change before the trip starts");
        }
        const settings = await ops.settings();
        if (booking.dateChangesUsed >= settings.freeDateChangeCount) {
          throw new HttpError(409, "The free date change is already used");
        }
        if (
          booking.pickupAt.getTime() - now.getTime() <
          settings.freeDateChangeMinHours * HOUR_MS
        ) {
          throw new HttpError(409, "Date changes close before pickup");
        }
        if (next.pickupAt.getTime() <= now.getTime() || next.returnAt <= next.pickupAt) {
          throw new HttpError(400, "Pickup must be in the future");
        }
        const shop = await ops.pickup(booking.pickupPointId);
        assertShopOpen(next, shop?.openingHours ?? []);
        const priced = quoteLocked(booking, next.pickupAt, next.returnAt);
        if (priced.rentPaise !== booking.priceSnapshot.rentPaise) {
          throw new HttpError(409, "A date change keeps the booked price");
        }
        if (
          !(await slotFree(
            ops,
            booking.vehicleId,
            booking.id,
            next.pickupAt,
            next.returnAt,
            now,
          ))
        ) {
          throw new HttpError(409, "That time is no longer available");
        }
        booking.pickupAt = next.pickupAt;
        booking.returnAt = next.returnAt;
        booking.dateChangesUsed += 1;
        await ops.saveBooking(booking);
        await moveLocks(ops, booking);
        return {
          pickupAt: booking.pickupAt,
          returnAt: booking.returnAt,
          status: booking.status,
        };
      });
    },

    async requestExtension(
      actor: Actor,
      bookingId: string,
      returnAt: Date,
      now = new Date(),
    ) {
      const quoted = await input.store.transaction(async (ops) => {
        const booking = await ownedCustomer(ops, actor, bookingId);
        if (booking.status !== "CONFIRMED" && booking.status !== "ON_TRIP") {
          throw new HttpError(409, "The trip can be extended once it is confirmed");
        }
        if (returnAt <= booking.returnAt) {
          throw new HttpError(400, "The new return must be later");
        }
        const shop = await ops.pickup(booking.pickupPointId);
        assertShopOpen({ returnAt }, shop?.openingHours ?? []);
        if (
          !(await slotFree(
            ops,
            booking.vehicleId,
            booking.id,
            booking.pickupAt,
            returnAt,
            now,
          ))
        ) {
          throw new HttpError(409, "That time is no longer available");
        }
        const priced = quoteLocked(booking, booking.pickupAt, returnAt);
        const feePaise = extensionFeePaise(
          booking.priceSnapshot.bookingFeePaise,
          priced.bookingFeePaise,
        );
        if (feePaise === 0) {
          writeQuote(booking, priced);
          booking.returnAt = returnAt;
          booking.pendingExtension = undefined;
          await ops.saveBooking(booking);
          await moveLocks(ops, booking);
        } else {
          booking.pendingExtension = { returnAt, feePaise };
          await ops.saveBooking(booking);
        }
        return { feePaise, returnAt: booking.returnAt, status: booking.status };
      });
      if (quoted.feePaise === 0 || !input.charge) return quoted;
      const razorpay = await input.charge(actor, bookingId, quoted.feePaise);
      return { ...quoted, razorpay };
    },

    async applyPaidExtension(
      bookingId: string,
      amountPaise: number,
      paymentId: string,
      now = new Date(),
    ) {
      return input.store.transaction(async (ops) => {
        const booking = await required(ops, bookingId);
        const pending = booking.pendingExtension;
        if (!pending) return { status: booking.status, returnAt: booking.returnAt };
        if (pending.feePaise !== amountPaise) {
          await ops.insertRefund({
            bookingId,
            paymentId,
            amountPaise,
            reason: "Extension fee did not match",
          });
          return { status: booking.status, returnAt: booking.returnAt };
        }
        const free = await slotFree(
          ops,
          booking.vehicleId,
          booking.id,
          booking.pickupAt,
          pending.returnAt,
          now,
        );
        if (!free) {
          booking.pendingExtension = undefined;
          await ops.saveBooking(booking);
          await ops.insertRefund({
            bookingId,
            paymentId,
            amountPaise,
            reason: "Extension time was taken",
          });
          return { status: booking.status, returnAt: booking.returnAt };
        }
        writeQuote(booking, quoteLocked(booking, booking.pickupAt, pending.returnAt));
        booking.returnAt = pending.returnAt;
        booking.pendingExtension = undefined;
        await ops.saveBooking(booking);
        await moveLocks(ops, booking);
        return { status: booking.status, returnAt: booking.returnAt };
      });
    },

    async reportBreakdown(
      actor: Actor,
      bookingId: string,
      body: { latitude: number; longitude: number; photoKey: string },
      now = new Date(),
    ) {
      await input.photos.assertPrivateImages(actor, [body.photoKey]);
      return input.store.transaction(async (ops) => {
        const booking = await ownedParty(ops, actor, bookingId);
        if (booking.status !== "ON_TRIP" && booking.status !== "INCIDENT") {
          throw new HttpError(409, "A breakdown is reported during the trip");
        }
        if (await ops.pendingIncident(booking.id, "breakdown")) {
          throw new HttpError(409, "This trip already has an open breakdown");
        }
        const incident = await ops.insertIncident({
          bookingId: booking.id,
          reportedBy: actor.userId,
          kind: "breakdown",
          at: now,
          latitude: body.latitude,
          longitude: body.longitude,
          photoKey: body.photoKey,
          outcome: "pending",
          notes: "",
          unusedFeePaise: 0,
          unusedPartnerPaise: 0,
        });
        return { incidentId: incident.id, status: booking.status };
      });
    },

    async callBreakdown(actor: Actor, bookingId: string, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        const incident = await requiredBreakdown(ops, booking.id);
        if (incident.partnerCalledAt) return { calledAt: incident.partnerCalledAt };
        const settings = await ops.settings();
        if (
          now.getTime() >
          incident.at.getTime() + settings.breakdownCallMinutes * MINUTE_MS
        ) {
          throw new HttpError(409, "Call within the breakdown window");
        }
        incident.partnerCalledAt = now;
        await ops.saveIncident(incident);
        return { calledAt: now };
      });
    },

    async fixBreakdown(actor: Actor, bookingId: string, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        const incident = await requiredBreakdown(ops, booking.id);
        incident.outcome = "fixed";
        incident.resolvedAt = now;
        await ops.saveIncident(incident);
        if (booking.status === "INCIDENT") {
          transitionBooking(booking, {
            to: "ON_TRIP",
            actorId: actor.userId,
            role: "partner",
            reason: "Breakdown fixed",
            at: now,
          });
          await ops.saveBooking(booking);
        }
        return { status: booking.status, outcome: incident.outcome };
      });
    },

    async replaceVehicle(
      actor: Actor,
      bookingId: string,
      vehicleId: string,
      now = new Date(),
    ) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        const incident = await openBreakdown(ops, booking, now);
        if (vehicleId === booking.vehicleId) {
          throw new HttpError(409, "Choose a different vehicle");
        }
        const vehicle = await ops.vehicle(vehicleId);
        if (!vehicle || vehicle.partnerId !== booking.partnerId) {
          throw new HttpError(404, "Vehicle not found");
        }
        const papers = await ops.papers(vehicle.id, vehicle.partnerId);
        if (
          !passesSafety({
            listed: vehicle.listed,
            vehicleStatus: vehicle.status,
            partnerStatus: "approved",
            returnAt: booking.returnAt,
            vehiclePapers: papers.filter((paper) => paper.scope === "vehicle"),
            partnerPapers: papers.filter((paper) => paper.scope === "partner"),
          })
        ) {
          throw new HttpError(409, "That vehicle cannot be booked");
        }
        const partner = await ops.partner(vehicle.partnerId);
        if (!partner || partner.verificationStatus !== "approved") {
          throw new HttpError(409, "That vehicle cannot be booked");
        }
        if (
          !(await slotFree(
            ops,
            vehicle.id,
            booking.id,
            booking.pickupAt,
            booking.returnAt,
            now,
          ))
        ) {
          throw new HttpError(409, "That vehicle is not free");
        }
        booking.vehicleId = vehicle.id;
        incident.outcome = "replacement";
        incident.resolvedAt = now;
        incident.replacementVehicleId = vehicle.id;
        await ops.saveIncident(incident);
        await ops.saveBooking(booking);
        await moveLocks(ops, booking);
        return { status: booking.status, vehicleId: vehicle.id };
      });
    },

    async refundUnusedTime(actor: Actor, bookingId: string, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        const incident = await openBreakdown(ops, booking, now);
        const share = unusedTimePaise({
          pickupAt: booking.pickupAt,
          returnAt: booking.returnAt,
          stoppedAt: incident.at,
          bookingFeePaise: booking.priceSnapshot.bookingFeePaise,
          partnerPayablePaise: booking.priceSnapshot.partnerPayablePaise,
        });
        incident.outcome = "unused_time_refund";
        incident.resolvedAt = now;
        incident.unusedFeePaise = share.feePaise;
        incident.unusedPartnerPaise = share.partnerPaise;
        await ops.saveIncident(incident);
        if (share.feePaise > 0) {
          await ops.insertRefund({
            bookingId: booking.id,
            amountPaise: share.feePaise,
            reason: "Unused time after a breakdown",
          });
        }
        if (booking.status === "ON_TRIP") {
          transitionBooking(booking, {
            to: "INCIDENT",
            actorId: actor.userId,
            role: "partner",
            reason: "Breakdown not fixed",
            at: now,
          });
        }
        transitionBooking(booking, {
          to: "CANCELLED",
          actorId: actor.userId,
          role: "partner",
          reason: "Unused time refunded",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        return {
          status: booking.status,
          refundPaise: share.feePaise,
          partnerPaise: share.partnerPaise,
        };
      });
    },

    async sos(
      actor: Actor,
      bookingId: string,
      body: { latitude: number; longitude: number },
      now = new Date(),
    ) {
      const shared = await input.store.transaction(async (ops) => {
        const booking = await ownedParty(ops, actor, bookingId);
        if (booking.status !== "ON_TRIP") {
          throw new HttpError(409, "SOS is available during the trip");
        }
        transitionBooking(booking, {
          to: "INCIDENT",
          actorId: actor.userId,
          role: actor.role,
          reason: "SOS",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.insertIncident({
          bookingId: booking.id,
          reportedBy: actor.userId,
          kind: "sos",
          at: now,
          latitude: body.latitude,
          longitude: body.longitude,
          photoKey: "",
          outcome: "pending",
          notes: "",
          unusedFeePaise: 0,
          unusedPartnerPaise: 0,
        });
        return { partnerId: booking.partnerId, status: booking.status };
      });
      const location = `${body.latitude}, ${body.longitude}`;
      await input.alerts.shareSos({
        bookingId,
        partnerId: shared.partnerId,
        location,
      });
      return { status: shared.status, location };
    },

    async openDispute(
      actor: Actor,
      bookingId: string,
      body: { reason: string; evidenceKeys: string[] },
      now = new Date(),
    ) {
      await input.photos.assertPrivateImages(actor, body.evidenceKeys);
      return input.store.transaction(async (ops) => {
        const booking = await ownedParty(ops, actor, bookingId);
        if (await ops.openDispute(booking.id)) {
          throw new HttpError(409, "This booking already has an open dispute");
        }
        transitionBooking(booking, {
          to: "DISPUTED",
          actorId: actor.userId,
          role: actor.role,
          reason: body.reason,
          at: now,
        });
        await ops.saveBooking(booking);
        const dispute = await ops.insertDispute({
          bookingId: booking.id,
          openedBy: actor.userId,
          reason: body.reason,
          status: "open",
          evidenceKeys: body.evidenceKeys,
          resolution: "",
          refundPaise: 0,
        });
        return { disputeId: dispute.id, status: booking.status };
      });
    },

    async decideDispute(
      actor: Actor,
      bookingId: string,
      body: {
        outcome: "completed" | "cancelled";
        resolution: string;
        refundPaise?: number;
      },
      now = new Date(),
    ) {
      return input.store.transaction(async (ops) => {
        if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
        const booking = await required(ops, bookingId);
        const dispute = await ops.openDispute(booking.id);
        if (!dispute) throw new HttpError(404, "Dispute not found");
        const refundPaise = body.refundPaise ?? 0;
        if (!Number.isInteger(refundPaise) || refundPaise < 0) {
          throw new HttpError(400, "Refund must be a whole number of paise");
        }
        const already = await ops.refundedPaise(booking.id);
        if (refundPaise > booking.priceSnapshot.bookingFeePaise - already) {
          throw new HttpError(409, "Refund is larger than the booking fee still held");
        }
        transitionBooking(booking, {
          to: body.outcome === "completed" ? "COMPLETED" : "CANCELLED",
          actorId: actor.userId,
          role: "admin",
          reason: body.resolution,
          at: now,
        });
        await ops.saveBooking(booking);
        if (body.outcome === "cancelled") await ops.deleteLocks(booking.id);
        dispute.status = "resolved";
        dispute.resolution = body.resolution;
        dispute.decidedBy = actor.userId;
        dispute.refundPaise = refundPaise;
        await ops.saveDispute(dispute);
        if (refundPaise > 0) {
          await ops.insertRefund({
            bookingId: booking.id,
            amountPaise: refundPaise,
            reason: body.resolution,
          });
        }
        return { status: booking.status, refundPaise };
      });
    },

    async review(
      actor: Actor,
      bookingId: string,
      body: { rating: number; comment: string },
    ) {
      return input.store.transaction(async (ops) => {
        const booking = await ownedCustomer(ops, actor, bookingId);
        if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
          throw new HttpError(400, "Rating must be from 1 to 5");
        }
        if (booking.status !== "COMPLETED") {
          throw new HttpError(409, "A review is available once the trip is completed");
        }
        await ops.insertReview({
          bookingId: booking.id,
          customerId: booking.customerId,
          partnerId: booking.partnerId,
          vehicleId: booking.vehicleId,
          rating: body.rating,
          comment: body.comment,
        });
        return { rating: body.rating };
      });
    },
  };
}

export type TripService = ReturnType<typeof createTripService>;

export function mongoTripAlerts(notifier: Notifier): TripAlerts {
  return {
    async shareSos({ bookingId, partnerId, location }) {
      const partner = await Partner.findById(partnerId).lean();
      const admins = await User.find({ role: "admin", status: "active" }).lean();
      const ids = new Set<string>(admins.map((user) => String(user._id)));
      if (partner) ids.add(String(partner.userId));
      for (const userId of ids) {
        const user = await User.findById(userId).lean();
        if (!user) continue;
        await notifier.send({
          userId,
          phone: user.phone,
          pushToken: user.expoPushToken ?? undefined,
          template: "sos",
          bookingId,
          when: location,
          path: templateScreen(
            user.role === "admin" ? "admin" : "partner",
            "sos",
            bookingId,
          ),
        });
      }
    },
  };
}

async function required(ops: BookingOps, bookingId: string): Promise<StoredBooking> {
  const booking = await ops.booking(bookingId);
  if (!booking) throw new HttpError(404, "Booking not found");
  return booking;
}

async function ownedCustomer(ops: BookingOps, actor: Actor, bookingId: string) {
  const booking = await required(ops, bookingId);
  if (actor.role !== "customer" || booking.customerId !== actor.userId) {
    throw new HttpError(404, "Booking not found");
  }
  return booking;
}

async function ownedPartner(ops: BookingOps, actor: Actor, bookingId: string) {
  if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
  const booking = await required(ops, bookingId);
  const partner = await ops.partner(booking.partnerId);
  if (!partner || partner.userId !== actor.userId) throw new HttpError(403, "Forbidden");
  return booking;
}

async function ownedParty(ops: BookingOps, actor: Actor, bookingId: string) {
  if (actor.role === "customer") return ownedCustomer(ops, actor, bookingId);
  if (actor.role === "partner") return ownedPartner(ops, actor, bookingId);
  throw new HttpError(403, "Forbidden");
}

async function requiredBreakdown(
  ops: BookingOps,
  bookingId: string,
): Promise<StoredIncident> {
  const incident = await ops.pendingIncident(bookingId, "breakdown");
  if (!incident) throw new HttpError(404, "There is no open breakdown");
  return incident;
}

async function openBreakdown(ops: BookingOps, booking: StoredBooking, now: Date) {
  const incident = await requiredBreakdown(ops, booking.id);
  const settings = await ops.settings();
  if (now.getTime() < incident.at.getTime() + settings.breakdownFixHours * HOUR_MS) {
    throw new HttpError(409, "Wait until the fix window has passed");
  }
  return incident;
}

async function slotFree(
  ops: BookingOps,
  vehicleId: string,
  exceptBookingId: string,
  pickupAt: Date,
  returnAt: Date,
  now: Date,
) {
  const [settings, occupancy] = await Promise.all([
    ops.settings(),
    ops.occupancy(vehicleId),
  ]);
  return isAvailable({
    pickupAt,
    returnAt,
    gapMinutes: settings.bookingGapMinutes,
    now,
    bookings: occupancy.bookings.filter((row) => row.id !== exceptBookingId),
    locks: occupancy.locks.filter((row) => row.bookingId !== exceptBookingId),
  });
}

async function moveLocks(ops: BookingOps, booking: StoredBooking) {
  for (const lock of await ops.locksForBooking(booking.id)) {
    lock.vehicleId = booking.vehicleId;
    lock.from = booking.pickupAt;
    lock.to = booking.returnAt;
    lock.expiresAt = booking.returnAt;
    await ops.saveLock(lock);
  }
}

function quoteLocked(booking: StoredBooking, pickupAt: Date, returnAt: Date): PriceQuote {
  const snapshot = booking.priceSnapshot;
  return quotePrice({
    pickupAt,
    returnAt,
    pricePerDayPaise: snapshot.pricePerDayPaise,
    pricePerHalfDayPaise: snapshot.pricePerHalfDayPaise,
    depositPaise: snapshot.depositPaise,
    distanceMetres: snapshot.deliveryDistanceMetres,
    bookingFeeBps: snapshot.bookingFeeBps,
    deliveryFeePerKmPaise: snapshot.deliveryFeePerKmPaise,
  });
}

function writeQuote(booking: StoredBooking, quote: PriceQuote) {
  booking.priceSnapshot = {
    ...booking.priceSnapshot,
    rentPaise: quote.rentPaise,
    deliveryFeePaise: quote.deliveryFeePaise,
    bookingFeePaise: quote.bookingFeePaise,
    partnerPayablePaise: quote.partnerPayablePaise,
    rentWeeks: quote.rentWeeks,
    rentDays: quote.rentDays,
    rentHours: quote.rentHours,
  };
}

function couponCodeFor(): string {
  return `DK${randomBytes(4).toString("hex").toUpperCase()}`;
}
