import { Schema, model } from "mongoose";

const otpSchema = new Schema(
  {
    _id: { type: String, required: true },
    phone: { type: String, required: true, match: /^\+[1-9]\d{7,14}$/ },
    // Empty on an admin's password sign-in: that challenge only tracks the authenticator
    // step and never had a texted code. "required" would reject the empty string.
    codeHash: { type: String, default: "" },
    salt: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, required: true, min: 0 },
    totpAttempts: { type: Number, required: true, min: 0 },
    consumedAt: { type: Date, default: null },
    mfaJti: { type: String },
    mfaExpiresAt: { type: Date, default: null },
    mfaUsedAt: { type: Date, default: null },
    createdAt: { type: Date, required: true },
  },
  { collection: "otp_challenges", timestamps: false },
);

otpSchema.index({ phone: 1, createdAt: -1 });
otpSchema.index({ mfaJti: 1 }, { unique: true, sparse: true });

const sessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    familyId: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    createdAt: { type: Date, required: true },
  },
  { collection: "auth_sessions", timestamps: false },
);

sessionSchema.index({ familyId: 1 });
sessionSchema.index({ userId: 1 });

const adminFactorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    ciphertext: { type: String, required: true },
  },
  { collection: "admin_factors", timestamps: true },
);

export const OtpChallenge = model("OtpChallenge", otpSchema);
export const AuthSession = model("AuthSession", sessionSchema);
export const AdminFactor = model("AdminFactor", adminFactorSchema);
