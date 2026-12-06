import { Schema, model, type InferSchemaType } from "mongoose";
import { photoKeySchema, ROLES } from "@drivekhom/shared";
import { testDataFields, wholeNumber } from "./common.js";

const USER_STATUSES = ["active", "suspended"] as const;
const USER_REVIEWS = ["pending", "approved", "rejected"] as const;

const userSchema = new Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\+[1-9]\d{7,14}$/,
    },
    name: { type: String, required: true, trim: true, minlength: 1 },
    role: { type: String, required: true, enum: ROLES },
    status: { type: String, required: true, enum: USER_STATUSES, default: "active" },
    verificationStatus: {
      type: String,
      required: true,
      enum: USER_REVIEWS,
      default: "pending",
    },
    reviewReason: { type: String, trim: true, default: "" },
    expoPushToken: { type: String, trim: true },
    // Salted scrypt hash of the password. Never read unless asked for.
    passwordHash: { type: String, select: false },
    passwordSalt: { type: String, select: false },
    ...testDataFields,
  },
  { timestamps: true, collection: "users" },
);

userSchema.index({ seedKey: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1 });

const customerProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    city: { type: String, required: true, trim: true, default: "Guwahati" },
    ...testDataFields,
  },
  { timestamps: true, collection: "customer_profiles" },
);

customerProfileSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

const PARTNER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;

const partnerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    shopName: { type: String, required: true, trim: true, minlength: 1 },
    verificationStatus: {
      type: String,
      required: true,
      enum: PARTNER_STATUSES,
      default: "pending",
    },
    warningCount: { ...wholeNumber(true, 0), default: 0 },
    reviewReason: { type: String, trim: true, default: "" },
    // Private storage keys of the papers uploaded at sign-up.
    tradeLicenceKey: { type: String, trim: true, default: "" },
    aadhaarKey: { type: String, trim: true, default: "" },
    gstKey: { type: String, trim: true, default: "" },
    shopPhotoKey: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: (value: string) =>
          value === "" || photoKeySchema.safeParse(value).success,
        message: "Shop photo must be a stored public photo key",
      },
    },
    ...testDataFields,
  },
  { timestamps: true, collection: "partners" },
);

partnerSchema.index({ seedKey: 1 }, { unique: true, sparse: true });
partnerSchema.index({ verificationStatus: 1 });

export type User = InferSchemaType<typeof userSchema>;
export type CustomerProfile = InferSchemaType<typeof customerProfileSchema>;
export type Partner = InferSchemaType<typeof partnerSchema>;

export const User = model("User", userSchema);
export const CustomerProfile = model("CustomerProfile", customerProfileSchema);
export const Partner = model("Partner", partnerSchema);

export { PARTNER_STATUSES, USER_REVIEWS, USER_STATUSES };
