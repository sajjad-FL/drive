import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { accessSecret, readAccessToken } from "./access";
import { authed } from "./authed";
import { readBookings, type TripBooking } from "./trip-view";

/** The phone number in the session, as "+91 98765 43210". Empty when it cannot be read. */
export async function sessionPhone(): Promise<string> {
  const jar = await cookies();
  await connection();
  const phone =
    readAccessToken(jar.get("dk_access")?.value ?? "", accessSecret())?.phone ?? "";
  const match = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return match ? `+91 ${match[1]} ${match[2]}` : phone;
}

export type LicenceStatus = {
  /** The name given with the licence, or empty. */
  name: string;
  reviewStatus: "pending" | "approved" | "rejected";
  reviewReason: string;
  vehicleTypes: string[];
  expiresAt: string;
};

/** The customer's newest driving licence, null when none was sent, or "error". */
export const loadLicence = cache(readLicence);

/** The name given at sign-up. Accounts made before names were asked are "Customer". */
export const accountName = cache(async (): Promise<string> => {
  const result = await authed("/account/me", "GET");
  if (!result.ok || typeof result.body !== "object" || result.body === null) return "";
  const name = (result.body as { name?: unknown }).name;
  return typeof name === "string" && name !== "Customer" ? name.trim() : "";
});

async function readLicence(): Promise<LicenceStatus | null | "error"> {
  const result = await authed("/documents/driving-licence", "GET");
  if (!result.ok) return "error";
  const body = result.body;
  if (typeof body !== "object" || body === null || !("licence" in body)) return "error";
  const licence = (body as { licence: unknown }).licence;
  if (licence === null) return null;
  if (typeof licence !== "object") return "error";
  const row = licence as Record<string, unknown>;
  if (
    (row.reviewStatus !== "pending" &&
      row.reviewStatus !== "approved" &&
      row.reviewStatus !== "rejected") ||
    typeof row.expiresAt !== "string" ||
    !Array.isArray(row.vehicleTypes)
  ) {
    return "error";
  }
  return {
    name: typeof row.name === "string" ? row.name : "",
    reviewStatus: row.reviewStatus,
    reviewReason: typeof row.reviewReason === "string" ? row.reviewReason : "",
    vehicleTypes: row.vehicleTypes.filter(
      (type): type is string => typeof type === "string",
    ),
    expiresAt: row.expiresAt,
  };
}

/** Time left until a moment. Render-time clock reads live here, after connection(). */
export function msUntil(iso: string): number {
  return Date.parse(iso) - Date.now();
}

/** The customer's bookings, or null when they could not be loaded. Read once per request. */
export const myBookings = cache(async (): Promise<TripBooking[] | null> => {
  const result = await authed("/bookings", "GET");
  return result.ok ? readBookings(result.body) : null;
});

/** Up to two capital letters from a name, or empty. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** A short status for the licence, with its colours. */
export function licenceBadge(licence: LicenceStatus | null | "error"): {
  text: string;
  tone: string;
  /** Something for the customer to do or wait for. */
  attention: boolean;
} {
  if (licence === "error") {
    return { text: "Unknown", tone: "bg-[#eef2f8] text-muted", attention: false };
  }
  if (!licence) {
    return { text: "Not sent", tone: "bg-[#fff4dc] text-[#b45309]", attention: true };
  }
  if (licence.reviewStatus === "approved") {
    return { text: "Approved", tone: "bg-[#e6f8ec] text-[#15803d]", attention: false };
  }
  if (licence.reviewStatus === "pending") {
    return { text: "In review", tone: "bg-[#fff4dc] text-[#b45309]", attention: true };
  }
  return { text: "Not accepted", tone: "bg-[#fff1f2] text-[#be123c]", attention: true };
}
