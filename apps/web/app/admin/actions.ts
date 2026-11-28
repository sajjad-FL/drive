"use server";

import { revalidatePath } from "next/cache";
import { authed } from "../../lib/authed";
import { kolkataIso, rupeesToPaise } from "../../lib/when";
import type { DeskSettings } from "../../lib/admin-desk";

export type ActionResult = { ok: true; note?: string } | { ok: false; error: string };

const idPattern = /^[a-f0-9]{24}$/i;
const kinds = new Set(["users", "partners", "vehicles", "documents"]);

export async function reviewItem(input: {
  kind: string;
  id: string;
  decision: "approve" | "reject";
  reason: string;
}): Promise<ActionResult> {
  if (!kinds.has(input.kind) || !idPattern.test(input.id)) {
    return { ok: false, error: "Choose an item to review" };
  }
  const reason = input.reason.trim();
  if (reason.length === 0) return { ok: false, error: "Add a reason" };
  return call(`/admin/${input.kind}/${input.id}/review`, "POST", {
    decision: input.decision,
    reason,
  });
}

export async function refundBooking(input: {
  bookingId: string;
  reason: string;
  amount: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Choose a booking" };
  const reason = input.reason.trim();
  if (reason.length === 0) return { ok: false, error: "Add a reason" };
  const body: { reason: string; amountPaise?: number } = { reason };
  if (input.amount.trim() !== "") {
    const amountPaise = rupeesToPaise(input.amount);
    if (amountPaise === null || amountPaise < 1) {
      return { ok: false, error: "Enter the refund in rupees" };
    }
    body.amountPaise = amountPaise;
  }
  return call(`/admin/bookings/${input.bookingId}/refunds`, "POST", body);
}

export async function decideDispute(input: {
  bookingId: string;
  outcome: "completed" | "cancelled";
  resolution: string;
  amount: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Choose a booking" };
  const resolution = input.resolution.trim();
  if (resolution.length === 0) return { ok: false, error: "Add the decision" };
  const body: { outcome: string; resolution: string; refundPaise?: number } = {
    outcome: input.outcome,
    resolution,
  };
  if (input.amount.trim() !== "") {
    const refundPaise = rupeesToPaise(input.amount);
    if (refundPaise === null) return { ok: false, error: "Enter the refund in rupees" };
    body.refundPaise = refundPaise;
  }
  return call(`/admin/bookings/${input.bookingId}/dispute`, "POST", body);
}

export async function saveAdminSettings(settings: DeskSettings): Promise<ActionResult> {
  return call("/admin/settings", "PATCH", settings);
}

export async function issueCoupon(input: {
  customerId: string;
  amount: string;
  reason: string;
  expires: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.customerId))
    return { ok: false, error: "Add the customer id" };
  const amountPaise = rupeesToPaise(input.amount);
  if (amountPaise === null || amountPaise < 1) {
    return { ok: false, error: "Enter the coupon in rupees" };
  }
  const reason = input.reason.trim();
  if (reason.length === 0) return { ok: false, error: "Add a reason" };
  const expiresAt = kolkataIso(`${input.expires}T00:00`);
  if (!expiresAt) return { ok: false, error: "Add the expiry date" };
  const result = await authed("/admin/coupons", "POST", {
    customerId: input.customerId,
    amountPaise,
    reason,
    expiresAt,
  });
  if (!result.ok) return result;
  const code =
    isRecord(result.body) && typeof result.body.code === "string" ? result.body.code : "";
  revalidatePath("/admin");
  return { ok: true, note: code ? `Coupon ${code}` : "Coupon saved" };
}

async function call(
  path: string,
  method: "POST" | "PATCH",
  body?: unknown,
): Promise<ActionResult> {
  const result = await authed(path, method, body);
  if (!result.ok) return result;
  revalidatePath("/admin");
  return { ok: true };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
