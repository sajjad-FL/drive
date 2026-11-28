import { Types } from "mongoose";
import { HttpError } from "../http/errors.js";
import type {
  JobBooking,
  JobContact,
  JobQueue,
  JobRules,
  JobSource,
  QueuedJob,
} from "./jobs.js";
import { Job } from "../models/jobs.js";
import { Booking } from "../models/booking.js";
import { Partner, User } from "../models/identity.js";
import { Settings, initialSettings } from "../models/system.js";

const ACTIVE = ["PAYMENT_PENDING", "REQUESTED", "CONFIRMED", "ON_TRIP"] as const;

export function mongoJobQueue(): JobQueue {
  return {
    async upsert(job) {
      const key = `${job.name}:${job.bookingId}`;
      const existing = await Job.findOne({ key });
      if (!existing) {
        try {
          await Job.create({ ...job, key, status: "pending", attempts: 0 });
        } catch (error: unknown) {
          if (!duplicate(error)) throw error;
        }
        return;
      }
      if (existing.status === "pending") {
        existing.runAt = job.runAt;
        await existing.save();
      }
    },
    async claim(now, staleBefore) {
      // ponytail: one atomic claim. Two API processes cannot take the same job.
      const doc = await Job.findOneAndUpdate(
        {
          $or: [
            { status: "pending", runAt: { $lte: now } },
            { status: "running", lockedAt: { $lte: staleBefore } },
          ],
        },
        { $set: { status: "running", lockedAt: now }, $inc: { attempts: 1 } },
        { sort: { runAt: 1 }, new: true },
      ).lean();
      return doc ? queuedFrom(doc) : null;
    },
    async finish(id) {
      await Job.updateOne(
        { _id: asId(id) },
        { $set: { status: "done" }, $unset: { lockedAt: "" } },
      );
    },
    async release(id, runAt, failed) {
      await Job.updateOne(
        { _id: asId(id) },
        {
          $set: { status: failed ? "failed" : "pending", runAt },
          $unset: { lockedAt: "" },
        },
      );
    },
  };
}

export function mongoJobSource(): JobSource {
  return {
    async rules() {
      const row = await Settings.findOne({ key: "default" }).lean();
      const rules: JobRules = {
        pickupReminderHours:
          row?.pickupReminderHours ?? initialSettings.pickupReminderHours,
        readyReplyMinutes: row?.readyReplyMinutes ?? initialSettings.readyReplyMinutes,
        noShowAfterHours: row?.noShowAfterHours ?? initialSettings.noShowAfterHours,
      };
      return rules;
    },
    async bookings() {
      const docs = await Booking.find({ status: { $in: [...ACTIVE] } }).lean();
      return docs.map(bookingFrom);
    },
    async booking(id) {
      const doc = await Booking.findById(asId(id)).lean();
      return doc ? bookingFrom(doc) : null;
    },
    async contact(userId) {
      const doc = await User.findById(asId(userId)).lean();
      if (!doc) return null;
      return contactFrom(doc);
    },
    async admins() {
      const docs = await User.find({ role: "admin", status: "active" }).lean();
      return docs.map(contactFrom);
    },
    async partnerUserId(partnerId) {
      const doc = await Partner.findById(asId(partnerId)).lean();
      return doc ? String(doc.userId) : null;
    },
    async nextBooking(vehicleId, after, exceptId) {
      const doc = await Booking.findOne({
        _id: { $ne: asId(exceptId) },
        vehicleId: asId(vehicleId),
        pickupAt: { $gte: after },
        status: { $in: ["REQUESTED", "CONFIRMED"] },
      })
        .sort({ pickupAt: 1 })
        .lean();
      return doc ? bookingFrom(doc) : null;
    },
  };
}

export function mongoPushTokens() {
  return {
    async save(userId: string, token: string) {
      const result = await User.updateOne(
        { _id: asId(userId) },
        { $set: { expoPushToken: token } },
      );
      if (result.matchedCount === 0) throw new HttpError(404, "Account not found");
    },
    async clear(userId: string, token: string) {
      await User.updateOne(
        { _id: asId(userId), expoPushToken: token },
        { $unset: { expoPushToken: 1 } },
      );
    },
    async unset(userId: string) {
      await User.updateOne({ _id: asId(userId) }, { $unset: { expoPushToken: 1 } });
    },
  };
}

function contactFrom(doc: {
  _id: unknown;
  phone: string;
  expoPushToken?: string | null;
}): JobContact {
  return {
    userId: String(doc._id),
    phone: doc.phone,
    pushToken: doc.expoPushToken ?? undefined,
  };
}

function bookingFrom(doc: {
  _id: unknown;
  status: JobBooking["status"];
  customerId: unknown;
  partnerId: unknown;
  vehicleId: unknown;
  pickupAt: Date;
  returnAt: Date;
  holdExpiresAt?: Date | null;
  acceptBy?: Date | null;
  readyConfirmedAt?: Date | null;
}): JobBooking {
  return {
    id: String(doc._id),
    status: doc.status,
    customerId: String(doc.customerId),
    partnerId: String(doc.partnerId),
    vehicleId: String(doc.vehicleId),
    pickupAt: doc.pickupAt,
    returnAt: doc.returnAt,
    holdExpiresAt: doc.holdExpiresAt ?? undefined,
    acceptBy: doc.acceptBy ?? undefined,
    readyConfirmedAt: doc.readyConfirmedAt ?? undefined,
  };
}

function queuedFrom(doc: {
  _id: unknown;
  key: string;
  name: string;
  bookingId: string;
  runAt: Date;
  status: QueuedJob["status"];
  lockedAt?: Date | null;
  attempts: number;
}): QueuedJob {
  return {
    id: String(doc._id),
    key: doc.key,
    name: doc.name as QueuedJob["name"],
    bookingId: doc.bookingId,
    runAt: doc.runAt,
    status: doc.status,
    lockedAt: doc.lockedAt ?? undefined,
    attempts: doc.attempts,
  };
}

function asId(id: string): Types.ObjectId | null {
  return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
}

function duplicate(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === 11000
  );
}
