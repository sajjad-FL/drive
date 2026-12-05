import { Schema, model, type InferSchemaType } from "mongoose";
import { VEHICLE_TYPES } from "@drivekhom/shared";
import { fileKey, paise, pointSchema, testDataFields, wholeNumber } from "./common.js";

function isFileKey(value: string): boolean {
  return value.length > 0 && !/^https?:\/\//i.test(value);
}

/**
 * Opening hours are Guwahati wall-clock times (Asia/Kolkata), not UTC instants.
 * A recurring local schedule has no single UTC offset to store.
 */
const openingHourSchema = new Schema(
  {
    day: { type: Number, required: true, min: 0, max: 6 },
    closed: { type: Boolean, required: true },
    opens: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    closes: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  },
  { _id: false },
);

const pickupPointSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    location: { type: pointSchema, required: true },
    openingHours: {
      type: [openingHourSchema],
      required: true,
      validate: {
        validator(hours: Array<{ closed: boolean; opens?: string; closes?: string }>) {
          return hours.every((hour) => hour.closed || (hour.opens && hour.closes));
        },
        message: "An open day needs opens and closes",
      },
    },
    /** The shop's own ride rules: its terms and conditions, one per line. */
    rules: { type: [String], default: [] },
    ...testDataFields,
  },
  { timestamps: true, collection: "pickup_points" },
);

pickupPointSchema.index({ location: "2dsphere" });
pickupPointSchema.index({ partnerId: 1 });
pickupPointSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

const VEHICLE_STATUSES = ["pending_review", "approved", "rejected", "inactive"] as const;
const FUEL_RULES = ["full_to_full", "same_level"] as const;

const vehicleSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true },
    pickupPointId: { type: Schema.Types.ObjectId, ref: "PickupPoint", required: true },
    type: { type: String, required: true, enum: VEHICLE_TYPES },
    brand: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    registrationNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    photos: {
      type: [String],
      default: [],
      validate: {
        validator: (values: string[]) => values.every(isFileKey),
        message: "Photos must be file keys, not URLs",
      },
    },
    pricePerHourPaise: paise(),
    pricePerDayPaise: paise(),
    pricePerWeekPaise: paise(),
    pricePerHalfDayPaise: paise(false),
    depositPaise: paise(),
    includedKmPerDay: wholeNumber(),
    extraKmRatePaise: paise(),
    lateFeePerHourPaise: paise(),
    fuelRule: { type: String, required: true, enum: FUEL_RULES },
    status: {
      type: String,
      required: true,
      enum: VEHICLE_STATUSES,
      default: "pending_review",
    },
    reviewReason: { type: String, trim: true, default: "" },
    listed: { type: Boolean, required: true, default: true },
    ...testDataFields,
  },
  { timestamps: true, collection: "vehicles" },
);

vehicleSchema.index({ partnerId: 1, status: 1, type: 1 });
vehicleSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

const DOCUMENT_TYPES = [
  "driving_licence",
  "rental_licence",
  "rc",
  "permit",
  "insurance",
  "fitness",
  "puc",
] as const;

const DOCUMENT_OWNERS = ["user", "partner", "vehicle"] as const;
const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
const LICENCE_TYPES = new Set<string>(["driving_licence", "rental_licence"]);

const documentSchema = new Schema(
  {
    ownerType: { type: String, required: true, enum: DOCUMENT_OWNERS },
    ownerId: { type: Schema.Types.ObjectId, required: true },
    type: { type: String, required: true, enum: DOCUMENT_TYPES },
    fileKey: fileKey(),
    expiresAt: { type: Date, required: true },
    reviewStatus: {
      type: String,
      required: true,
      enum: REVIEW_STATUSES,
      default: "pending",
    },
    reviewReason: { type: String, trim: true, default: "" },
    expiryWarningsSent: { type: [Number], default: [] },
    vehicleTypes: { type: [{ type: String, enum: VEHICLE_TYPES }], default: [] },
    consent: {
      givenAt: { type: Date },
      purpose: { type: String, trim: true },
    },
    ...testDataFields,
  },
  { timestamps: true, collection: "documents" },
);

documentSchema.pre("validate", function () {
  if (LICENCE_TYPES.has(this.type) && this.consent?.givenAt === undefined) {
    throw new Error("Licence documents need recorded consent");
  }
  if (this.type === "driving_licence" && this.vehicleTypes.length === 0) {
    throw new Error("A driving licence needs the vehicle types it covers");
  }
});

documentSchema.index({ ownerType: 1, ownerId: 1, type: 1 });
documentSchema.index({ expiresAt: 1 });
documentSchema.index({ reviewStatus: 1 });
documentSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

export type PickupPoint = InferSchemaType<typeof pickupPointSchema>;
export type Vehicle = InferSchemaType<typeof vehicleSchema>;
export type DocumentRecord = InferSchemaType<typeof documentSchema>;

export const PickupPoint = model("PickupPoint", pickupPointSchema);
export const Vehicle = model("Vehicle", vehicleSchema);
export const DocumentRecord = model("Document", documentSchema);

export {
  DOCUMENT_OWNERS,
  DOCUMENT_TYPES,
  FUEL_RULES,
  VEHICLE_STATUSES,
  pickupPointSchema,
  vehicleSchema,
};
