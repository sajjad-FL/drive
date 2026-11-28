import { Schema, model, type InferSchemaType } from "mongoose";
import { paise, testDataFields } from "./common.js";

const PAYMENT_STATUSES = ["created", "authorized", "captured", "failed"] as const;

const paymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    amountPaise: paise(),
    status: { type: String, required: true, enum: PAYMENT_STATUSES, default: "created" },
    razorpayOrderId: { type: String, trim: true },
    razorpayPaymentId: { type: String, trim: true },
    capturedAt: { type: Date },
    ...testDataFields,
  },
  { timestamps: true, collection: "payments" },
);

paymentSchema.index({ bookingId: 1 });
paymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ status: 1, capturedAt: 1 });

const REFUND_STATUSES = ["pending", "processed", "failed"] as const;

const refundSchema = new Schema(
  {
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    amountPaise: paise(),
    reason: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: REFUND_STATUSES, default: "pending" },
    razorpayRefundId: { type: String, trim: true },
    ...testDataFields,
  },
  { timestamps: true, collection: "refunds" },
);

refundSchema.index({ paymentId: 1 });
refundSchema.index({ bookingId: 1 });
refundSchema.index({ razorpayRefundId: 1 }, { unique: true, sparse: true });
refundSchema.index({ status: 1, createdAt: 1 });

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amountPaise: paise(),
    reason: { type: String, required: true, trim: true },
    expiresAt: { type: Date, required: true },
    redeemedAt: { type: Date },
    sourceBookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    ...testDataFields,
  },
  { timestamps: true, collection: "coupons" },
);

couponSchema.index({ customerId: 1, redeemedAt: 1 });
couponSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

const webhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, trim: true },
    event: { type: String, required: true, trim: true },
    at: { type: Date, required: true },
  },
  { timestamps: false, collection: "webhook_events" },
);

export type Payment = InferSchemaType<typeof paymentSchema>;
export type Refund = InferSchemaType<typeof refundSchema>;
export type Coupon = InferSchemaType<typeof couponSchema>;
export type WebhookEvent = InferSchemaType<typeof webhookEventSchema>;

export const Payment = model("Payment", paymentSchema);
export const Refund = model("Refund", refundSchema);
export const Coupon = model("Coupon", couponSchema);
export const WebhookEvent = model("WebhookEvent", webhookEventSchema);
