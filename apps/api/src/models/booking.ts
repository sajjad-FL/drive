import { Schema, model, type InferSchemaType } from "mongoose";
import { BOOKING_STATUSES } from "@drivekhom/shared";
import { assertBookingStatusWrite } from "../domain/booking-status.js";
import { paise, testDataFields, wholeNumber } from "./common.js";

const priceSnapshotSchema = new Schema(
  {
    rentPaise: paise(),
    deliveryFeePaise: paise(),
    bookingFeePaise: paise(),
    partnerPayablePaise: paise(),
    depositPaise: paise(),
    rentWeeks: wholeNumber(),
    rentDays: wholeNumber(),
    rentHours: wholeNumber(),
    deliveryDistanceMetres: wholeNumber(),
    deliveryFeePerKmPaise: paise(),
    pricePerHourPaise: paise(),
    pricePerDayPaise: paise(),
    pricePerWeekPaise: paise(),
    pricePerHalfDayPaise: paise(false),
    extraKmRatePaise: paise(),
    lateFeePerHourPaise: paise(),
    includedKmPerDay: wholeNumber(),
    bookingFeeBps: wholeNumber(),
    currency: { type: String, required: true, enum: ["INR"], default: "INR" },
  },
  { _id: false },
);

const statusEventSchema = new Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true, enum: BOOKING_STATUSES },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    at: { type: Date, required: true },
    reason: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const bookingSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true },
    pickupPointId: { type: Schema.Types.ObjectId, ref: "PickupPoint", required: true },
    status: { type: String, required: true, enum: BOOKING_STATUSES },
    pickupAt: { type: Date, required: true },
    returnAt: { type: Date, required: true },
    priceSnapshot: { type: priceSnapshotSchema, required: true },
    statusHistory: { type: [statusEventSchema], required: true },
    holdExpiresAt: { type: Date },
    acceptBy: { type: Date },
    readyConfirmedAt: { type: Date },
    dateChangesUsed: { ...wholeNumber(true, 0), default: 0 },
    pendingExtension: {
      type: new Schema(
        {
          returnAt: { type: Date, required: true },
          feePaise: paise(),
        },
        { _id: false },
      ),
    },
    handoverCode: {
      type: new Schema(
        {
          iv: { type: String, required: true },
          tag: { type: String, required: true },
          ciphertext: { type: String, required: true },
          expiresAt: { type: Date, required: true },
          attempts: { ...wholeNumber(true, 0), default: 0 },
          usedAt: { type: Date },
        },
        { _id: false },
      ),
    },
    ...testDataFields,
  },
  { timestamps: true, collection: "bookings" },
);

bookingSchema.pre("save", function () {
  assertBookingStatusWrite(this);
});

bookingSchema.index({ customerId: 1, status: 1 });
bookingSchema.index({ partnerId: 1, status: 1 });
bookingSchema.index({ vehicleId: 1, pickupAt: 1, returnAt: 1 });
bookingSchema.index({ status: 1 });

const SLOT_PURPOSES = ["payment_hold", "reserved", "blocked"] as const;

const slotLockSchema = new Schema(
  {
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    purpose: { type: String, required: true, enum: SLOT_PURPOSES },
    ...testDataFields,
  },
  { timestamps: true, collection: "slot_locks" },
);

slotLockSchema.index({ vehicleId: 1, from: 1, to: 1 }, { unique: true });
slotLockSchema.index({ vehicleId: 1, expiresAt: 1 });

export type Booking = InferSchemaType<typeof bookingSchema>;
export type SlotLock = InferSchemaType<typeof slotLockSchema>;

export const Booking = model("Booking", bookingSchema);
export const SlotLock = model("SlotLock", slotLockSchema);
