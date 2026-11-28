import { Schema, model, type InferSchemaType } from "mongoose";
import { paise, testDataFields, wholeNumber } from "./common.js";

const HANDOVER_KINDS = ["pickup", "return"] as const;

const handoverSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    kind: { type: String, required: true, enum: HANDOVER_KINDS },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    at: { type: Date, required: true },
    odometerKm: wholeNumber(),
    fuelNote: { type: String, trim: true, default: "" },
    photoKeys: {
      type: [String],
      default: [],
      validate: {
        validator: (values: string[]) =>
          values.every((value) => value.length > 0 && !/^https?:\/\//i.test(value)),
        message: "Photos must be private file keys",
      },
    },
    notes: { type: String, trim: true, default: "" },
    licenceSeen: { type: Boolean, required: true, default: false },
    balancePaise: { ...paise(), default: 0 },
    depositPaise: { ...paise(), default: 0 },
    drivenKm: { ...wholeNumber(), default: 0 },
    includedKm: { ...wholeNumber(), default: 0 },
    extraKm: { ...wholeNumber(), default: 0 },
    extraKmPaise: { ...paise(), default: 0 },
    lateHours: { ...wholeNumber(), default: 0 },
    lateFeePaise: { ...paise(), default: 0 },
    damagePaise: { ...paise(), default: 0 },
    damage: {
      type: [
        new Schema(
          {
            description: { type: String, required: true, trim: true },
            amountPaise: paise(),
            photoKeys: {
              type: [String],
              required: true,
              validate: {
                validator: (values: string[]) =>
                  values.length > 0 &&
                  values.every(
                    (value) => value.length > 0 && !/^https?:\/\//i.test(value),
                  ),
                message: "Damage photos must be private file keys",
              },
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    ...testDataFields,
  },
  { timestamps: true, collection: "handovers" },
);

handoverSchema.index({ bookingId: 1, kind: 1 }, { unique: true });

const INCIDENT_KINDS = ["breakdown", "damage", "sos"] as const;
const INCIDENT_OUTCOMES = [
  "pending",
  "fixed",
  "replacement",
  "unused_time_refund",
] as const;

const incidentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, required: true, enum: INCIDENT_KINDS },
    at: { type: Date, required: true },
    partnerCalledAt: { type: Date },
    resolvedAt: { type: Date },
    outcome: {
      type: String,
      required: true,
      enum: INCIDENT_OUTCOMES,
      default: "pending",
    },
    latitude: { type: Number },
    longitude: { type: Number },
    photoKey: { type: String, trim: true, default: "" },
    unusedFeePaise: { ...paise(), default: 0 },
    unusedPartnerPaise: { ...paise(), default: 0 },
    replacementVehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle" },
    notes: { type: String, trim: true, default: "" },
    ...testDataFields,
  },
  { timestamps: true, collection: "incidents" },
);

incidentSchema.index({ bookingId: 1 });

const DISPUTE_STATUSES = ["open", "resolved"] as const;

const disputeSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    openedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: DISPUTE_STATUSES, default: "open" },
    evidenceKeys: {
      type: [String],
      default: [],
      validate: {
        validator: (values: string[]) =>
          values.every((value) => value.length > 0 && !/^https?:\/\//i.test(value)),
        message: "Evidence must be private file keys",
      },
    },
    resolution: { type: String, trim: true, default: "" },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    refundPaise: { ...paise(), default: 0 },
    ...testDataFields,
  },
  { timestamps: true, collection: "disputes" },
);

disputeSchema.index({ bookingId: 1 });
disputeSchema.index({ status: 1 });

const reviewSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      unique: true,
    },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true },
    rating: { ...wholeNumber(true, 1), max: 5 },
    comment: { type: String, trim: true, default: "" },
    ...testDataFields,
  },
  { timestamps: true, collection: "reviews" },
);

reviewSchema.index({ partnerId: 1 });
reviewSchema.index({ vehicleId: 1 });

export type Handover = InferSchemaType<typeof handoverSchema>;
export type Incident = InferSchemaType<typeof incidentSchema>;
export type Dispute = InferSchemaType<typeof disputeSchema>;
export type Review = InferSchemaType<typeof reviewSchema>;

export const Handover = model("Handover", handoverSchema);
export const Incident = model("Incident", incidentSchema);
export const Dispute = model("Dispute", disputeSchema);
export const Review = model("Review", reviewSchema);
