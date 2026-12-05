import mongoose, { Types, type ClientSession } from "mongoose";
import { HttpError } from "../http/errors.js";
import { transitionBooking } from "./booking-status.js";
import type { OwnedPaper } from "./availability.js";
import type {
  BookingOps,
  BookingStore,
  LicenceView,
  PriceSettings,
  ShopPickup,
  StoredBooking,
  StoredDispute,
  StoredHandover,
  StoredIncident,
  StoredLock,
} from "./booking-store.js";
import { Booking, SlotLock } from "../models/booking.js";
import { Dispute, Handover, Incident, Review } from "../models/operations.js";
import { DocumentRecord, PickupPoint, Vehicle } from "../models/catalog.js";
import { Partner } from "../models/identity.js";
import { Coupon, Payment, Refund } from "../models/payments.js";
import { Settings, initialSettings } from "../models/system.js";

export function mongoBookingStore(): BookingStore {
  return {
    async transaction(work) {
      const session = await mongoose.startSession();
      try {
        let value: Awaited<ReturnType<typeof work>> | undefined;
        try {
          await session.withTransaction(async () => {
            value = await work(oneAtATime(ops(session)));
          });
        } catch (error: unknown) {
          if (isDuplicate(error)) {
            throw new HttpError(409, "That time is no longer available");
          }
          throw error;
        }
        if (value === undefined) throw new HttpError(500, "Booking was not saved");
        return value;
      } finally {
        await session.endSession();
      }
    },
  };
}

/**
 * MongoDB rejects two operations at once on one transaction's session ("Only servers in a
 * sharded cluster can start a new transaction…"). The booking service often asks for
 * several things with Promise.all, so queue each call behind the one before it.
 */
function oneAtATime(target: BookingOps): BookingOps {
  let tail: Promise<unknown> = Promise.resolve();
  return new Proxy(target, {
    get(object, key, receiver) {
      const value: unknown = Reflect.get(object, key, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const run = tail.then(() =>
          (value as (...a: unknown[]) => unknown).apply(object, args),
        );
        tail = run.catch(() => undefined);
        return run;
      };
    },
  });
}

function ops(session: ClientSession): BookingOps {
  return {
    async settings(): Promise<PriceSettings> {
      const row = await Settings.findOne({ key: "default" }).session(session).lean();
      return {
        bookingFeeBps: row?.bookingFeeBps ?? initialSettings.bookingFeeBps,
        paymentHoldMinutes: row?.paymentHoldMinutes ?? initialSettings.paymentHoldMinutes,
        partnerAcceptMinutes:
          row?.partnerAcceptMinutes ?? initialSettings.partnerAcceptMinutes,
        bookingGapMinutes: row?.bookingGapMinutes ?? initialSettings.bookingGapMinutes,
        fullRefundCancelHours:
          row?.fullRefundCancelHours ?? initialSettings.fullRefundCancelHours,
        lateCancelKeepFeeBps:
          row?.lateCancelKeepFeeBps ?? initialSettings.lateCancelKeepFeeBps,
        freeDateChangeMinHours:
          row?.freeDateChangeMinHours ?? initialSettings.freeDateChangeMinHours,
        freeDateChangeCount:
          row?.freeDateChangeCount ?? initialSettings.freeDateChangeCount,
        breakdownCallMinutes:
          row?.breakdownCallMinutes ?? initialSettings.breakdownCallMinutes,
        breakdownFixHours: row?.breakdownFixHours ?? initialSettings.breakdownFixHours,
        noShowAfterHours: row?.noShowAfterHours ?? initialSettings.noShowAfterHours,
        handoverPhotoMin: row?.handoverPhotoMin ?? initialSettings.handoverPhotoMin,
        documentWarnDays: row?.documentWarnDays ?? [...initialSettings.documentWarnDays],
        idDocumentRetentionDays:
          row?.idDocumentRetentionDays ?? initialSettings.idDocumentRetentionDays,
        pickupReminderHours:
          row?.pickupReminderHours ?? initialSettings.pickupReminderHours,
        readyReplyMinutes: row?.readyReplyMinutes ?? initialSettings.readyReplyMinutes,
        deliveryFeePerKmPaise:
          row?.deliveryFeePerKmPaise ?? initialSettings.deliveryFeePerKmPaise,
        carsEnabled: row?.carsEnabled ?? initialSettings.carsEnabled,
      };
    },

    async saveSettings(next) {
      await Settings.updateOne(
        { key: "default" },
        { $set: { key: "default", ...next } },
        { upsert: true, session },
      );
    },

    async adminSnapshot() {
      // One query at a time: a transaction's session cannot run two at once.
      const bookings = await Booking.find()
        .sort({ pickupAt: -1 })
        .session(session)
        .lean();
      const incidents = await Incident.find().session(session).lean();
      const disputes = await Dispute.find().session(session).lean();
      const handovers = await Handover.find().session(session).lean();
      const refunds = await Refund.find().sort({ createdAt: -1 }).session(session).lean();
      const coupons = await Coupon.find().session(session).lean();
      return {
        bookings: bookings.map((doc) => bookingFrom(doc)),
        incidents: incidents.map((doc) => incidentFrom(doc)),
        disputes: disputes.map((doc) => disputeFrom(doc)),
        handovers: handovers.map((doc) => handoverFrom(doc)),
        refunds: refunds.map((doc) => ({
          id: String(doc._id),
          bookingId: String(doc.bookingId),
          amountPaise: doc.amountPaise,
          reason: doc.reason,
          status: doc.status,
        })),
        coupons: coupons.map((doc) => ({
          code: doc.code,
          customerId: String(doc.customerId),
          amountPaise: doc.amountPaise,
          reason: doc.reason,
          expiresAt: doc.expiresAt,
          ...(doc.sourceBookingId
            ? { sourceBookingId: String(doc.sourceBookingId) }
            : {}),
          ...(doc.redeemedAt ? { redeemedAt: doc.redeemedAt } : {}),
        })),
      };
    },

    async vehicle(id) {
      const doc = await Vehicle.findById(asId(id)).session(session).lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        partnerId: String(doc.partnerId),
        pickupPointId: String(doc.pickupPointId),
        type: doc.type,
        status: doc.status,
        listed: doc.listed === true,
        pricePerHourPaise: doc.pricePerHourPaise,
        pricePerDayPaise: doc.pricePerDayPaise,
        pricePerWeekPaise: doc.pricePerWeekPaise,
        pricePerHalfDayPaise: doc.pricePerHalfDayPaise ?? undefined,
        depositPaise: doc.depositPaise,
        includedKmPerDay: doc.includedKmPerDay,
        extraKmRatePaise: doc.extraKmRatePaise,
        lateFeePerHourPaise: doc.lateFeePerHourPaise,
      };
    },

    async partner(id) {
      const doc = await Partner.findById(asId(id)).session(session).lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        userId: String(doc.userId),
        verificationStatus: doc.verificationStatus,
      };
    },

    async pickup(id) {
      const doc = await PickupPoint.findById(asId(id)).session(session).lean();
      return doc ? pickupFrom(doc) : null;
    },

    async papers(vehicleId, partnerId) {
      const docs = await DocumentRecord.find({
        $or: [
          { ownerType: "vehicle", ownerId: asId(vehicleId) },
          { ownerType: "partner", ownerId: asId(partnerId), type: "rental_licence" },
        ],
      })
        .session(session)
        .lean();
      return docs.map((doc): OwnedPaper => ({
        ownerId: String(doc.ownerId),
        scope: doc.ownerType === "partner" ? "partner" : "vehicle",
        type: doc.type,
        reviewStatus: doc.reviewStatus,
        expiresAt: doc.expiresAt,
      }));
    },

    async licences(userId) {
      const docs = await DocumentRecord.find({
        ownerType: "user",
        ownerId: asId(userId),
        type: "driving_licence",
      })
        .session(session)
        .lean();
      return docs.map((doc): LicenceView => ({
        userId,
        vehicleTypes: doc.vehicleTypes ?? [],
        reviewStatus: doc.reviewStatus,
        expiresAt: doc.expiresAt,
      }));
    },

    async occupancy(vehicleId) {
      const id = asId(vehicleId);
      const bookings = await Booking.find({ vehicleId: id }).session(session).lean();
      const locks = await SlotLock.find({ vehicleId: id }).session(session).lean();
      return {
        bookings: bookings.map((row) => ({
          id: String(row._id),
          status: row.status,
          pickupAt: row.pickupAt,
          returnAt: row.returnAt,
        })),
        locks: locks.map((row) => ({
          bookingId: row.bookingId ? String(row.bookingId) : undefined,
          purpose: row.purpose,
          from: row.from,
          to: row.to,
          expiresAt: row.expiresAt,
        })),
      };
    },

    async expireHolds(vehicleId, now) {
      const holds = await Booking.find({
        vehicleId: asId(vehicleId),
        status: "PAYMENT_PENDING",
        holdExpiresAt: { $lte: now },
      }).session(session);
      for (const row of holds) {
        const booking = bookingFrom(row);
        transitionBooking(booking, {
          to: "EXPIRED",
          actorId: booking.customerId,
          role: "system",
          reason: "Payment hold expired",
          at: now,
        });
        row.status = booking.status;
        row.set("statusHistory", booking.statusHistory);
        row.$locals.statusWrite = true;
        await row.save({ session });
        await SlotLock.deleteMany({ bookingId: row._id }).session(session);
      }
    },

    async touchVehicle(vehicleId) {
      // A write on the vehicle makes concurrent bookings conflict and retry,
      // so the second transaction sees the first lock.
      await Vehicle.updateOne(
        { _id: asId(vehicleId) },
        { $currentDate: { updatedAt: true } },
        { session },
      );
    },

    async booking(id) {
      const doc = await Booking.findById(asId(id)).session(session).lean();
      return doc ? bookingFrom(doc) : null;
    },

    async bookingsForCustomer(customerId) {
      const docs = await Booking.find({ customerId: asId(customerId) })
        .sort({ pickupAt: -1 })
        .session(session)
        .lean();
      return docs.map((doc) => bookingFrom(doc));
    },

    async bookingsForPartner(partnerId) {
      const docs = await Booking.find({ partnerId: asId(partnerId) })
        .sort({ pickupAt: 1 })
        .session(session)
        .lean();
      return docs.map((doc) => bookingFrom(doc));
    },

    async insertBooking(booking) {
      try {
        const [doc] = await Booking.create([bookingDocument(booking)], { session });
        if (!doc) throw new HttpError(500, "Booking was not saved");
        return bookingFrom(doc);
      } catch (error: unknown) {
        throw mapped(error);
      }
    },

    async saveBooking(booking) {
      const doc = await Booking.findById(asId(booking.id)).session(session);
      if (!doc) throw new HttpError(404, "Booking not found");
      doc.status = booking.status;
      doc.holdExpiresAt = booking.holdExpiresAt;
      doc.acceptBy = booking.acceptBy;
      doc.readyConfirmedAt = booking.readyConfirmedAt;
      doc.pickupAt = booking.pickupAt;
      doc.returnAt = booking.returnAt;
      doc.vehicleId = asId(booking.vehicleId) ?? doc.vehicleId;
      doc.dateChangesUsed = booking.dateChangesUsed;
      doc.set("priceSnapshot", booking.priceSnapshot);
      doc.set("pendingExtension", booking.pendingExtension);
      doc.set("handoverCode", booking.handoverCode);
      doc.set(
        "statusHistory",
        booking.statusHistory.map((event) => ({
          from: event.from,
          to: event.to,
          actorId: event.actorId,
          at: event.at,
          reason: event.reason,
        })),
      );
      doc.$locals.statusWrite = true;
      await doc.save({ session });
    },

    async insertLock(lock) {
      try {
        await SlotLock.create(
          [
            {
              vehicleId: lock.vehicleId,
              bookingId: lock.bookingId,
              from: lock.from,
              to: lock.to,
              expiresAt: lock.expiresAt,
              purpose: lock.purpose,
            },
          ],
          { session },
        );
      } catch (error: unknown) {
        throw mapped(error);
      }
    },

    async locksForBooking(bookingId) {
      const rows = await SlotLock.find({ bookingId: asId(bookingId) }).session(session);
      return rows.map((row): StoredLock => ({
        id: String(row._id),
        vehicleId: String(row.vehicleId),
        bookingId: row.bookingId ? String(row.bookingId) : undefined,
        from: row.from,
        to: row.to,
        expiresAt: row.expiresAt,
        purpose: row.purpose,
      }));
    },

    async saveLock(lock) {
      await SlotLock.updateOne(
        { _id: asId(lock.id) },
        {
          $set: {
            purpose: lock.purpose,
            expiresAt: lock.expiresAt,
            from: lock.from,
            to: lock.to,
            vehicleId: asId(lock.vehicleId),
          },
        },
        { session },
      );
    },

    async deleteLocks(bookingId) {
      await SlotLock.deleteMany({ bookingId: asId(bookingId) }).session(session);
    },

    async insertPayment(input) {
      await Payment.create(
        [
          {
            bookingId: input.bookingId,
            amountPaise: input.amountPaise,
            status: "created",
          },
        ],
        { session },
      );
    },

    async insertRefund(input) {
      const payment = input.paymentId
        ? await Payment.findById(asId(input.paymentId)).session(session)
        : await Payment.findOne({ bookingId: asId(input.bookingId) }).session(session);
      if (!payment) throw new HttpError(404, "Booking not found");
      await Refund.create(
        [
          {
            paymentId: payment._id,
            bookingId: input.bookingId,
            amountPaise: input.amountPaise,
            reason: input.reason,
            status: "pending",
          },
        ],
        { session },
      );
    },

    async handovers(bookingId) {
      const docs = await Handover.find({ bookingId: asId(bookingId) })
        .session(session)
        .lean();
      return docs.map(handoverFrom);
    },

    async insertHandover(handover) {
      try {
        const [doc] = await Handover.create([{ ...handover }], { session });
        if (!doc) throw new HttpError(500, "Handover was not saved");
        return handoverFrom(doc);
      } catch (error: unknown) {
        if (isDuplicate(error))
          throw new HttpError(409, "That handover is already recorded");
        throw error;
      }
    },

    async refundedPaise(bookingId) {
      const rows = await Refund.find({
        bookingId: asId(bookingId),
        status: { $ne: "failed" },
      })
        .session(session)
        .lean();
      return rows.reduce((sum, row) => sum + row.amountPaise, 0);
    },

    async warnPartner(partnerId) {
      const doc = await Partner.findByIdAndUpdate(
        asId(partnerId),
        { $inc: { warningCount: 1 } },
        { session, returnDocument: "after" },
      );
      if (!doc) throw new HttpError(404, "Booking not found");
      return doc.warningCount ?? 0;
    },

    async insertCoupon(input) {
      try {
        const doc = { ...input };
        if (!doc.sourceBookingId) delete doc.sourceBookingId;
        await Coupon.create([doc], { session });
      } catch (error: unknown) {
        if (isDuplicate(error)) throw new HttpError(409, "That coupon already exists");
        throw error;
      }
    },

    async pendingIncident(bookingId, kind) {
      const doc = await Incident.findOne({
        bookingId: asId(bookingId),
        outcome: "pending",
        ...(kind ? { kind } : {}),
      })
        .session(session)
        .lean();
      return doc ? incidentFrom(doc) : null;
    },

    async insertIncident(incident) {
      const [doc] = await Incident.create([incident], { session });
      if (!doc) throw new HttpError(500, "Booking was not saved");
      return incidentFrom(doc);
    },

    async saveIncident(incident) {
      const { id: _id, ...fields } = incident;
      await Incident.updateOne({ _id: asId(incident.id) }, { $set: fields }, { session });
    },

    async openDispute(bookingId) {
      const doc = await Dispute.findOne({ bookingId: asId(bookingId), status: "open" })
        .session(session)
        .lean();
      return doc ? disputeFrom(doc) : null;
    },

    async insertDispute(dispute) {
      const [doc] = await Dispute.create([dispute], { session });
      if (!doc) throw new HttpError(500, "Booking was not saved");
      return disputeFrom(doc);
    },

    async saveDispute(dispute) {
      const { id: _id, ...fields } = dispute;
      await Dispute.updateOne({ _id: asId(dispute.id) }, { $set: fields }, { session });
    },

    async insertReview(review) {
      try {
        await Review.create([review], { session });
      } catch (error: unknown) {
        if (isDuplicate(error))
          throw new HttpError(409, "This booking already has a review");
        throw error;
      }
    },

    async reviewsForPartner(partnerId) {
      const docs = await Review.find({ partnerId: asId(partnerId) })
        .session(session)
        .lean();
      return docs.map((doc) => ({
        id: String(doc._id),
        bookingId: String(doc.bookingId),
        customerId: String(doc.customerId),
        partnerId: String(doc.partnerId),
        vehicleId: String(doc.vehicleId),
        rating: doc.rating,
        comment: doc.comment ?? "",
      }));
    },

    async reviewForBooking(bookingId) {
      const doc = await Review.findOne({ bookingId: asId(bookingId) })
        .session(session)
        .lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        bookingId: String(doc.bookingId),
        customerId: String(doc.customerId),
        partnerId: String(doc.partnerId),
        vehicleId: String(doc.vehicleId),
        rating: doc.rating,
        comment: doc.comment ?? "",
      };
    },
  };
}

function bookingDocument(booking: Omit<StoredBooking, "id">) {
  return {
    customerId: booking.customerId,
    partnerId: booking.partnerId,
    vehicleId: booking.vehicleId,
    pickupPointId: booking.pickupPointId,
    status: booking.status,
    pickupAt: booking.pickupAt,
    returnAt: booking.returnAt,
    priceSnapshot: booking.priceSnapshot,
    statusHistory: booking.statusHistory.map((event) => ({
      from: event.from,
      to: event.to,
      actorId: event.actorId,
      at: event.at,
      reason: event.reason,
    })),
    holdExpiresAt: booking.holdExpiresAt,
    acceptBy: booking.acceptBy,
    readyConfirmedAt: booking.readyConfirmedAt,
    dateChangesUsed: booking.dateChangesUsed,
  };
}

function bookingFrom(source: object): StoredBooking {
  const doc = source as {
    _id: unknown;
    customerId: unknown;
    partnerId: unknown;
    vehicleId: unknown;
    pickupPointId: unknown;
    status: StoredBooking["status"];
    pickupAt: Date;
    returnAt: Date;
    priceSnapshot: StoredBooking["priceSnapshot"];
    statusHistory: {
      from?: StoredBooking["status"] | null;
      to: StoredBooking["status"];
      actorId: unknown;
      at: Date;
      reason: string;
    }[];
    holdExpiresAt?: Date | null;
    acceptBy?: Date | null;
    readyConfirmedAt?: Date | null;
    dateChangesUsed?: number;
    handoverCode?: StoredBooking["handoverCode"] | null;
    pendingExtension?: { returnAt: Date; feePaise: number } | null;
  };
  return {
    id: String(doc._id),
    customerId: String(doc.customerId),
    partnerId: String(doc.partnerId),
    vehicleId: String(doc.vehicleId),
    pickupPointId: String(doc.pickupPointId),
    status: doc.status,
    pickupAt: doc.pickupAt,
    returnAt: doc.returnAt,
    priceSnapshot: doc.priceSnapshot,
    statusHistory: doc.statusHistory.map((event) => ({
      from: event.from ?? null,
      to: event.to,
      actorId: String(event.actorId),
      at: event.at,
      reason: event.reason,
    })),
    holdExpiresAt: doc.holdExpiresAt ?? undefined,
    acceptBy: doc.acceptBy ?? undefined,
    readyConfirmedAt: doc.readyConfirmedAt ?? undefined,
    dateChangesUsed: doc.dateChangesUsed ?? 0,
    handoverCode: doc.handoverCode ?? undefined,
    pendingExtension: doc.pendingExtension ?? undefined,
    $locals: {},
  };
}

function incidentFrom(source: object): StoredIncident {
  const doc = source as StoredIncident & {
    _id: unknown;
    bookingId: unknown;
    reportedBy: unknown;
  };
  return {
    id: String(doc._id),
    bookingId: String(doc.bookingId),
    reportedBy: String(doc.reportedBy),
    kind: doc.kind,
    at: doc.at,
    latitude: doc.latitude,
    longitude: doc.longitude,
    photoKey: doc.photoKey ?? "",
    partnerCalledAt: doc.partnerCalledAt,
    resolvedAt: doc.resolvedAt,
    outcome: doc.outcome,
    notes: doc.notes ?? "",
    unusedFeePaise: doc.unusedFeePaise ?? 0,
    unusedPartnerPaise: doc.unusedPartnerPaise ?? 0,
    replacementVehicleId: doc.replacementVehicleId
      ? String(doc.replacementVehicleId)
      : undefined,
  };
}

function disputeFrom(source: object): StoredDispute {
  const doc = source as StoredDispute & {
    _id: unknown;
    bookingId: unknown;
    openedBy: unknown;
  };
  return {
    id: String(doc._id),
    bookingId: String(doc.bookingId),
    openedBy: String(doc.openedBy),
    reason: doc.reason,
    status: doc.status,
    evidenceKeys: doc.evidenceKeys ?? [],
    resolution: doc.resolution ?? "",
    decidedBy: doc.decidedBy ? String(doc.decidedBy) : undefined,
    refundPaise: doc.refundPaise ?? 0,
  };
}

function handoverFrom(source: object): StoredHandover {
  const doc = source as StoredHandover & {
    _id: unknown;
    bookingId: unknown;
    actorId: unknown;
  };
  return {
    id: String(doc._id),
    bookingId: String(doc.bookingId),
    kind: doc.kind,
    actorId: String(doc.actorId),
    at: doc.at,
    odometerKm: doc.odometerKm,
    fuelNote: doc.fuelNote,
    photoKeys: doc.photoKeys ?? [],
    licenceSeen: doc.licenceSeen === true,
    balancePaise: doc.balancePaise ?? 0,
    depositPaise: doc.depositPaise ?? 0,
    drivenKm: doc.drivenKm ?? 0,
    includedKm: doc.includedKm ?? 0,
    extraKm: doc.extraKm ?? 0,
    extraKmPaise: doc.extraKmPaise ?? 0,
    lateHours: doc.lateHours ?? 0,
    lateFeePaise: doc.lateFeePaise ?? 0,
    damagePaise: doc.damagePaise ?? 0,
    damage: doc.damage ?? [],
  };
}

function pickupFrom(doc: {
  _id: unknown;
  partnerId: unknown;
  location?: { coordinates?: number[] };
  openingHours?: {
    day: number;
    closed: boolean;
    opens?: string | null;
    closes?: string | null;
  }[];
}): ShopPickup | null {
  const coordinates = doc.location?.coordinates;
  const longitude = coordinates?.[0];
  const latitude = coordinates?.[1];
  if (typeof longitude !== "number" || typeof latitude !== "number") return null;
  return {
    id: String(doc._id),
    partnerId: String(doc.partnerId),
    longitude,
    latitude,
    openingHours: (doc.openingHours ?? []).map((hour) => ({
      day: hour.day,
      closed: hour.closed,
      opens: hour.opens ?? undefined,
      closes: hour.closes ?? undefined,
    })),
  };
}

function asId(id: string): Types.ObjectId | null {
  if (!Types.ObjectId.isValid(id)) return null;
  return new Types.ObjectId(id);
}

function isDuplicate(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === 11000
  );
}

function mapped(error: unknown): unknown {
  if (isDuplicate(error)) return new HttpError(409, "That time is no longer available");
  return error;
}
