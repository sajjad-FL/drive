"use server";

import { DRIVING_LICENCE_CONSENT } from "@drivekhom/shared";
import { revalidatePath } from "next/cache";
import { authed } from "../../lib/authed";
import { clearSession } from "../../lib/session";
import { formatPaise } from "../../lib/listing";
import { readOrder, readUpload } from "../../lib/trip-view";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

const idPattern = /^[a-f0-9]{24}$/i;

export async function startBooking(input: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
}): Promise<ActionResult<{ id: string }>> {
  if (!idPattern.test(input.vehicleId)) return { ok: false, error: "Invalid vehicle" };
  const result = await authed("/bookings", "POST", input);
  if (!result.ok) return result;
  if (!isRecord(result.body) || typeof result.body.id !== "string") {
    return { ok: false, error: "Unexpected booking response" };
  }
  revalidatePath("/account");
  return { ok: true, data: { id: result.body.id } };
}

export async function payBooking(
  bookingId: string,
): Promise<ActionResult<ReturnType<typeof readOrder>>> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${bookingId}/payment-order`, "POST");
  if (!result.ok) return result;
  const order = readOrder(result.body);
  if (!order) return { ok: false, error: "Unexpected payment response" };
  return { ok: true, data: order };
}

export async function confirmPayment(input: {
  bookingId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${input.bookingId}/payment/verify`, "POST", {
    razorpay_order_id: input.razorpay_order_id,
    razorpay_payment_id: input.razorpay_payment_id,
    razorpay_signature: input.razorpay_signature,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

export async function cancelBooking(
  bookingId: string,
): Promise<ActionResult<{ note: string }>> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${bookingId}/cancel`, "POST");
  if (!result.ok) return result;
  const refundPaise =
    isRecord(result.body) && typeof result.body.refundPaise === "number"
      ? result.body.refundPaise
      : 0;
  revalidatePath(`/account/bookings/${bookingId}`);
  revalidatePath("/account");
  return {
    ok: true,
    data: {
      note:
        refundPaise > 0
          ? `${formatPaise(refundPaise)} will be refunded.`
          : "The booking is cancelled.",
    },
  };
}

export async function changeDates(input: {
  bookingId: string;
  pickupAt: string;
  returnAt: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${input.bookingId}/date`, "POST", {
    pickupAt: input.pickupAt,
    returnAt: input.returnAt,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

export async function extendTrip(input: {
  bookingId: string;
  returnAt: string;
}): Promise<ActionResult<{ order: NonNullable<ReturnType<typeof readOrder>> | null }>> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${input.bookingId}/extension`, "POST", {
    returnAt: input.returnAt,
  });
  if (!result.ok) return result;
  const order = isRecord(result.body) ? readOrder(result.body.razorpay) : null;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true, data: { order } };
}

export async function reviewTrip(input: {
  bookingId: string;
  rating: number;
  comment: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { ok: false, error: "Choose a rating from 1 to 5" };
  }
  const result = await authed(`/bookings/${input.bookingId}/review`, "POST", {
    rating: input.rating,
    comment: input.comment,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

export async function presignUpload(input: {
  kind: "documents" | "photos";
  contentType: string;
  byteLength: number;
}): Promise<ActionResult<NonNullable<ReturnType<typeof readUpload>>>> {
  const path = input.kind === "documents" ? "/uploads/documents" : "/uploads/photos";
  const result = await authed(path, "POST", {
    contentType: input.contentType,
    byteLength: input.byteLength,
  });
  if (!result.ok) return result;
  const ticket = readUpload(result.body);
  if (!ticket) return { ok: false, error: "Unexpected upload response" };
  return { ok: true, data: ticket };
}

export async function saveLicence(input: {
  fullName: string;
  fileKey: string;
  contentType: string;
  expiresAt: string;
  vehicleTypes: string[];
}): Promise<ActionResult> {
  const result = await authed("/documents/driving-licence", "POST", {
    ...input,
    consentPurpose: DRIVING_LICENCE_CONSENT,
  });
  if (!result.ok) return result;
  revalidatePath("/account/licence");
  return { ok: true };
}

export async function deleteAccount(confirm: string): Promise<ActionResult> {
  const result = await authed("/account/deletion", "POST", { confirm });
  if (!result.ok) return result;
  await clearSession();
  return { ok: true };
}

export async function reportBreakdown(input: {
  bookingId: string;
  latitude: number;
  longitude: number;
  photoKey: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${input.bookingId}/breakdown`, "POST", {
    latitude: input.latitude,
    longitude: input.longitude,
    photoKey: input.photoKey,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

export async function handoverCode(
  bookingId: string,
): Promise<ActionResult<{ code: string }>> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${bookingId}/handover-code`, "POST");
  if (!result.ok) return result;
  const code =
    isRecord(result.body) && typeof result.body.code === "string" ? result.body.code : "";
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Unexpected handover code" };
  return { ok: true, data: { code } };
}

export async function decideBill(
  bookingId: string,
  body: { decision: "accept" } | { decision: "dispute"; reason: string },
): Promise<ActionResult> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  const payload =
    body.decision === "accept"
      ? { decision: "accept", depositRefundConfirmed: true }
      : { decision: "dispute", reason: body.reason.trim() };
  const result = await authed(`/bookings/${bookingId}/bill`, "POST", payload);
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${bookingId}`);
  return { ok: true };
}

export async function raiseDispute(input: {
  bookingId: string;
  reason: string;
  evidenceKeys: string[];
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const reason = input.reason.trim();
  if (reason.length === 0) return { ok: false, error: "Add a reason" };
  const result = await authed(`/bookings/${input.bookingId}/disputes`, "POST", {
    reason,
    evidenceKeys: input.evidenceKeys,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

export async function sendSos(input: {
  bookingId: string;
  latitude: number;
  longitude: number;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  const result = await authed(`/bookings/${input.bookingId}/sos`, "POST", {
    latitude: input.latitude,
    longitude: input.longitude,
  });
  if (!result.ok) return result;
  revalidatePath(`/account/bookings/${input.bookingId}`);
  return { ok: true };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
