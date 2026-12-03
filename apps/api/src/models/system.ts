import { Schema, model, type InferSchemaType } from "mongoose";
import { CARS_ENABLED } from "@drivekhom/shared";
import { testDataFields, wholeNumber } from "./common.js";

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    channel: {
      type: String,
      required: true,
      enum: ["push", "sms", "in_app"],
      default: "push",
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    href: { type: String, trim: true, default: "" },
    dedupeKey: { type: String, trim: true },
    readAt: { type: Date },
    ...testDataFields,
  },
  { timestamps: true, collection: "notifications" },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });

/**
 * Admin-editable rules. Booking code must read a stored row and pass the
 * numbers in. This object is only the first row inserted when none exists.
 */
export const initialSettings = {
  key: "default",
  bookingFeeBps: 1500,
  paymentHoldMinutes: 10,
  partnerAcceptMinutes: 30,
  bookingGapMinutes: 120,
  fullRefundCancelHours: 24,
  lateCancelKeepFeeBps: 5000,
  noShowAfterHours: 2,
  freeDateChangeMinHours: 24,
  freeDateChangeCount: 1,
  breakdownCallMinutes: 15,
  breakdownFixHours: 2,
  deliveryFeePerKmPaise: 1000,
  pickupReminderHours: 24,
  readyReplyMinutes: 60,
  handoverPhotoMin: 4,
  carsEnabled: CARS_ENABLED,
  documentWarnDays: [30, 7],
  idDocumentRetentionDays: 90,
} as const;

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    bookingFeeBps: wholeNumber(),
    paymentHoldMinutes: wholeNumber(),
    partnerAcceptMinutes: wholeNumber(),
    bookingGapMinutes: wholeNumber(),
    fullRefundCancelHours: wholeNumber(),
    lateCancelKeepFeeBps: wholeNumber(),
    noShowAfterHours: wholeNumber(),
    freeDateChangeMinHours: wholeNumber(),
    freeDateChangeCount: wholeNumber(),
    breakdownCallMinutes: wholeNumber(),
    breakdownFixHours: wholeNumber(),
    deliveryFeePerKmPaise: {
      ...wholeNumber(),
      default: initialSettings.deliveryFeePerKmPaise,
    },
    pickupReminderHours: {
      ...wholeNumber(),
      default: initialSettings.pickupReminderHours,
    },
    readyReplyMinutes: {
      ...wholeNumber(),
      default: initialSettings.readyReplyMinutes,
    },
    handoverPhotoMin: {
      ...wholeNumber(true, 1),
      default: initialSettings.handoverPhotoMin,
    },
    carsEnabled: { type: Boolean, required: true, default: CARS_ENABLED },
    documentWarnDays: {
      type: [Number],
      required: true,
      default: () => [...initialSettings.documentWarnDays],
    },
    idDocumentRetentionDays: {
      ...wholeNumber(),
      default: initialSettings.idDocumentRetentionDays,
    },
  },
  { timestamps: true, collection: "settings" },
);

settingsSchema.pre("validate", function () {
  if (this.bookingFeeBps > 10_000 || this.lateCancelKeepFeeBps > 10_000) {
    throw new Error("Basis points cannot exceed 10000");
  }
});

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true, trim: true },
    targetType: { type: String, required: true, trim: true },
    targetId: { type: String, required: true, trim: true },
    at: { type: Date, required: true },
    reason: { type: String, trim: true, default: "" },
    ...testDataFields,
  },
  { timestamps: true, collection: "audit_logs" },
);

auditLogSchema.index({ targetType: 1, targetId: 1, at: -1 });
auditLogSchema.index({ actorId: 1, at: -1 });
auditLogSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

export type Notification = InferSchemaType<typeof notificationSchema>;
export type Settings = InferSchemaType<typeof settingsSchema>;
export type AuditLog = InferSchemaType<typeof auditLogSchema>;

export const Notification = model("Notification", notificationSchema);
export const Settings = model("Settings", settingsSchema);
export const AuditLog = model("AuditLog", auditLogSchema);
