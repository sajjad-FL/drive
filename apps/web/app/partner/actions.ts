"use server";

import { RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";

import { revalidatePath } from "next/cache";
import { authed } from "../../lib/authed";
import { kolkataIso, rupeesToPaise } from "../../lib/when";

export type ActionResult = { ok: true } | { ok: false; error: string };

const idPattern = /^[a-f0-9]{24}$/i;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
const papers = new Set(["rental_licence", "rc", "permit", "insurance", "fitness", "puc"]);
const types = new Set(["scooter", "bike", "car"]);
const fuels = new Set(["full_to_full", "same_level"]);

export async function acceptRequest(bookingId: string): Promise<ActionResult> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  return call(`/bookings/${bookingId}/accept`, "POST", {});
}

export async function rejectRequest(
  bookingId: string,
  reason: string,
): Promise<ActionResult> {
  if (!idPattern.test(bookingId)) return { ok: false, error: "Invalid booking" };
  const text = reason.trim();
  if (text.length === 0) return { ok: false, error: "Add a reason" };
  return call(`/bookings/${bookingId}/reject`, "POST", { reason: text });
}

export async function saveBlock(input: {
  vehicleId: string;
  from: string;
  to: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.vehicleId)) return { ok: false, error: "Choose a vehicle" };
  const from = kolkataIso(input.from);
  const to = kolkataIso(input.to);
  if (!from || !to || from >= to)
    return { ok: false, error: "Choose a start and a later end" };
  return call(`/vehicles/${input.vehicleId}/blocks`, "POST", { from, to });
}

export async function removeBlock(
  vehicleId: string,
  blockId: string,
): Promise<ActionResult> {
  if (!idPattern.test(vehicleId) || !idPattern.test(blockId)) {
    return { ok: false, error: "Invalid block" };
  }
  return call(`/vehicles/${vehicleId}/blocks/${blockId}`, "DELETE");
}

export async function savePickup(input: {
  id?: string;
  name: string;
  address: string;
  longitude: number;
  latitude: number;
  opens: string;
  closes: string;
  closedDays: number[];
}): Promise<ActionResult> {
  const name = input.name.trim();
  const address = input.address.trim();
  if (name.length === 0 || address.length === 0) {
    return { ok: false, error: "Add a name and an address" };
  }
  if (
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180 ||
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90
  ) {
    return { ok: false, error: "Drop a pin on the map" };
  }
  const openingHours = week(input.opens, input.closes, input.closedDays);
  if (!openingHours) return { ok: false, error: "Set opening hours" };
  const body = {
    name,
    address,
    longitude: input.longitude,
    latitude: input.latitude,
    openingHours,
  };
  if (input.id) {
    if (!idPattern.test(input.id)) return { ok: false, error: "Invalid pickup point" };
    return call(`/pickup-points/${input.id}`, "PATCH", body);
  }
  return call("/pickup-points", "POST", body);
}

export async function saveVehicle(input: VehicleFields): Promise<ActionResult> {
  if (!idPattern.test(input.id)) return { ok: false, error: "Invalid vehicle" };
  const body = vehicleBody(input);
  if (typeof body === "string") return { ok: false, error: body };
  return call(`/vehicles/${input.id}`, "PATCH", body);
}

export async function createVehicle(input: VehicleFields): Promise<ActionResult> {
  const body = vehicleBody(input);
  if (typeof body === "string") return { ok: false, error: body };
  return call("/vehicles", "POST", body);
}

export async function finishVehiclePhoto(input: {
  fileKey: string;
  contentType: string;
}): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const result = await authed("/uploads/photos/finish", "POST", input);
  if (!result.ok) return result;
  if (!isRecord(result.body) || typeof result.body.key !== "string") {
    return { ok: false, error: "Unexpected photo response" };
  }
  return { ok: true, key: result.body.key };
}

export async function saveDocument(input: {
  type: string;
  fileKey: string;
  contentType: string;
  expiresAt: string;
  vehicleId?: string;
}): Promise<ActionResult> {
  if (!papers.has(input.type)) return { ok: false, error: "Choose a document" };
  if (!input.expiresAt) return { ok: false, error: "Add the expiry date" };
  const body: Record<string, string> = {
    type: input.type,
    fileKey: input.fileKey,
    contentType: input.contentType,
    expiresAt: input.expiresAt,
  };
  if (input.type === "rental_licence") body.consentPurpose = RENTAL_LICENCE_CONSENT;
  else {
    if (!input.vehicleId || !idPattern.test(input.vehicleId)) {
      return { ok: false, error: "Choose the vehicle this paper belongs to" };
    }
    body.vehicleId = input.vehicleId;
  }
  return call("/documents/partner", "POST", body);
}

export async function handOver(input: {
  bookingId: string;
  photoKeys: string[];
  odometerKm: number;
  fuelNote: string;
  balancePaise: number;
  depositPaise: number;
  otp: string;
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  if (!/^\d{6}$/.test(input.otp)) return { ok: false, error: "Enter the 6-digit code" };
  if (!Number.isInteger(input.odometerKm) || input.odometerKm < 0) {
    return { ok: false, error: "Record the odometer" };
  }
  if (input.fuelNote.trim() === "") return { ok: false, error: "Record the fuel level" };
  return call(`/bookings/${input.bookingId}/handover`, "POST", {
    licenceSeen: true,
    photoKeys: input.photoKeys,
    odometerKm: input.odometerKm,
    fuelNote: input.fuelNote.trim(),
    balancePaise: input.balancePaise,
    depositPaise: input.depositPaise,
    otp: input.otp,
  });
}

export async function recordReturn(input: {
  bookingId: string;
  photoKeys: string[];
  odometerKm: number;
  fuelNote: string;
  damage: { description: string; amountPaise: number; photoKeys: string[] }[];
}): Promise<ActionResult> {
  if (!idPattern.test(input.bookingId)) return { ok: false, error: "Invalid booking" };
  if (!Number.isInteger(input.odometerKm) || input.odometerKm < 0) {
    return { ok: false, error: "Record the odometer" };
  }
  if (input.fuelNote.trim() === "") return { ok: false, error: "Record the fuel level" };
  return call(`/bookings/${input.bookingId}/return`, "POST", {
    photoKeys: input.photoKeys,
    odometerKm: input.odometerKm,
    fuelNote: input.fuelNote.trim(),
    damage: input.damage,
  });
}

type VehicleFields = {
  id: string;
  pickupPointId: string;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  photos: string[];
  fuelRule: string;
  includedKmPerDay: number;
  hour: string;
  day: string;
  week: string;
  deposit: string;
  extraKm: string;
  lateFee: string;
};

function vehicleBody(input: VehicleFields): Record<string, unknown> | string {
  if (!idPattern.test(input.pickupPointId)) return "Choose a pickup point";
  if (!types.has(input.type)) return "Choose a vehicle type";
  if (!fuels.has(input.fuelRule)) return "Choose a fuel rule";
  const brand = input.brand.trim();
  const model = input.model.trim();
  const registrationNumber = input.registrationNumber.trim();
  if (brand.length === 0 || model.length === 0 || registrationNumber.length < 4) {
    return "Add the brand, model, and registration";
  }
  if (input.photos.length === 0) return "Add a photo";
  if (!Number.isInteger(input.includedKmPerDay) || input.includedKmPerDay < 0) {
    return "Included kilometres must be a whole number";
  }
  const pricePerHourPaise = rupeesToPaise(input.hour);
  const pricePerDayPaise = rupeesToPaise(input.day);
  const pricePerWeekPaise = rupeesToPaise(input.week);
  const depositPaise = rupeesToPaise(input.deposit);
  const extraKmRatePaise = rupeesToPaise(input.extraKm);
  const lateFeePerHourPaise = rupeesToPaise(input.lateFee);
  if (
    pricePerHourPaise === null ||
    pricePerDayPaise === null ||
    pricePerWeekPaise === null ||
    depositPaise === null ||
    extraKmRatePaise === null ||
    lateFeePerHourPaise === null
  ) {
    return "Enter prices in rupees";
  }
  return {
    pickupPointId: input.pickupPointId,
    type: input.type,
    brand,
    model,
    registrationNumber,
    photos: input.photos,
    pricePerHourPaise,
    pricePerDayPaise,
    pricePerWeekPaise,
    depositPaise,
    includedKmPerDay: input.includedKmPerDay,
    extraKmRatePaise,
    lateFeePerHourPaise,
    fuelRule: input.fuelRule,
  };
}

function week(opens: string, closes: string, closedDays: number[]) {
  if (!clock.test(opens) || !clock.test(closes) || opens >= closes) return null;
  if (closedDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return null;
  return [0, 1, 2, 3, 4, 5, 6].map((day) =>
    closedDays.includes(day)
      ? { day, closed: true }
      : { day, closed: false, opens, closes },
  );
}

async function call(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<ActionResult> {
  const result = await authed(path, method, body);
  if (!result.ok) return result;
  revalidatePath("/partner");
  return { ok: true };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
