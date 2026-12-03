import { bookingStatusSchema, type BookingStatus } from "@drivekhom/shared";
import { ApiError, apiJson } from "@/auth/api";
import { t } from "@/i18n";

export type ShopVehicle = {
  id: string;
  pickupPointId: string;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  photos: string[];
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  /** Rent for 12 hours. */
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  status: string;
  listed: boolean;
};

export type ShopPoint = { id: string; name: string };

export type ShopBlock = { id: string; vehicleId: string; from: string; to: string };

export type ShopBooking = {
  id: string;
  status: BookingStatus;
  acceptBy?: string;
  pickupAt: string;
  returnAt: string;
  vehicleId: string;
  partnerPayablePaise: number;
  depositPaise: number;
  bookingFeePaise: number;
};

export type MoneyBucket = {
  trips: number;
  commissionPaise: number;
  partnerPaise: number;
};

export type ShopDesk = {
  shopName: string;
  vehicles: ShopVehicle[];
  pickups: ShopPoint[];
  blocks: ShopBlock[];
  bookings: ShopBooking[];
  handoverPhotoMin: number;
  earnings: { completed: MoneyBucket; open: MoneyBucket; noShow: MoneyBucket };
};

export type BillLine = { label: string; paise: number };

export type VehicleInput = {
  pickupPointId: string;
  type: string;
  brand: string;
  model: string;
  registrationNumber: string;
  photos: string[];
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
};

export async function loadDesk(): Promise<ShopDesk> {
  const desk = readDesk(await apiJson("/partner/desk", { method: "GET", auth: true }));
  if (!desk) throw new ApiError(t("somethingWrong"), 200);
  return desk;
}

export async function acceptRequest(id: string): Promise<void> {
  await apiJson(`/bookings/${id}/accept`, { method: "POST", auth: true, body: {} });
}

export async function rejectRequest(id: string, reason: string): Promise<void> {
  await apiJson(`/bookings/${id}/reject`, {
    method: "POST",
    auth: true,
    body: { reason },
  });
}

export async function saveVehicle(id: string, input: VehicleInput): Promise<void> {
  await apiJson(id ? `/vehicles/${id}` : "/vehicles", {
    method: id ? "PATCH" : "POST",
    auth: true,
    body: input,
  });
}

export async function saveBlock(
  vehicleId: string,
  from: string,
  to: string,
): Promise<void> {
  await apiJson(`/vehicles/${vehicleId}/blocks`, {
    method: "POST",
    auth: true,
    body: { from, to },
  });
}

export async function removeBlock(vehicleId: string, blockId: string): Promise<void> {
  await apiJson(`/vehicles/${vehicleId}/blocks/${blockId}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function handOver(
  id: string,
  input: {
    photoKeys: string[];
    odometerKm: number;
    fuelNote: string;
    balancePaise: number;
    depositPaise: number;
    otp: string;
  },
): Promise<BookingStatus> {
  const body = record(
    await apiJson(`/bookings/${id}/handover`, {
      method: "POST",
      auth: true,
      body: { ...input, licenceSeen: true },
    }),
  );
  return readStatus(body?.status);
}

export async function recordReturn(
  id: string,
  input: {
    photoKeys: string[];
    odometerKm: number;
    fuelNote: string;
    damage: { description: string; amountPaise: number; photoKeys: string[] }[];
  },
): Promise<{ status: BookingStatus; lines: BillLine[] }> {
  const body = record(
    await apiJson(`/bookings/${id}/return`, { method: "POST", auth: true, body: input }),
  );
  return { status: readStatus(body?.status), lines: readLines(body?.lines) };
}

export function vehicleName(desk: ShopDesk, vehicleId: string): string {
  const vehicle = desk.vehicles.find((item) => item.id === vehicleId);
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : vehicleId;
}

function readStatus(value: unknown): BookingStatus {
  const status = bookingStatusSchema.safeParse(value);
  if (!status.success) throw new ApiError(t("somethingWrong"), 200);
  return status.data;
}

function readLines(value: unknown): BillLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((line) => {
    const row = record(line);
    if (!row || typeof row.label !== "string" || typeof row.paise !== "number") return [];
    return [{ label: row.label, paise: row.paise }];
  });
}

function readDesk(value: unknown): ShopDesk | null {
  const body = record(value);
  const vehicles = readList(body?.vehicles, readVehicle);
  const pickups = readList(body?.pickups, readPoint);
  const blocks = readList(body?.blocks, readBlock);
  const bookings = readList(body?.bookings, readBooking);
  const earnings = readEarnings(body?.earnings);
  if (
    !body ||
    typeof body.shopName !== "string" ||
    !vehicles ||
    !pickups ||
    !blocks ||
    !bookings ||
    !earnings ||
    typeof body.handoverPhotoMin !== "number"
  ) {
    return null;
  }
  return {
    shopName: body.shopName,
    vehicles,
    pickups,
    blocks,
    bookings,
    handoverPhotoMin: body.handoverPhotoMin,
    earnings,
  };
}

function readVehicle(value: unknown): ShopVehicle | null {
  const row = record(value);
  const prices = [
    row?.pricePerHourPaise,
    row?.pricePerDayPaise,
    row?.pricePerWeekPaise,
    row?.depositPaise,
    row?.includedKmPerDay,
    row?.extraKmRatePaise,
    row?.lateFeePerHourPaise,
  ];
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.pickupPointId !== "string" ||
    typeof row.type !== "string" ||
    typeof row.brand !== "string" ||
    typeof row.model !== "string" ||
    typeof row.registrationNumber !== "string" ||
    !Array.isArray(row.photos) ||
    row.photos.some((photo) => typeof photo !== "string") ||
    prices.some((price) => typeof price !== "number" || !Number.isInteger(price)) ||
    typeof row.fuelRule !== "string" ||
    typeof row.status !== "string" ||
    typeof row.listed !== "boolean"
  ) {
    return null;
  }
  return {
    id: row.id,
    pickupPointId: row.pickupPointId,
    type: row.type,
    brand: row.brand,
    model: row.model,
    registrationNumber: row.registrationNumber,
    photos: row.photos.filter((photo): photo is string => typeof photo === "string"),
    pricePerHourPaise: row.pricePerHourPaise as number,
    pricePerDayPaise: row.pricePerDayPaise as number,
    pricePerWeekPaise: row.pricePerWeekPaise as number,
    pricePerHalfDayPaise:
      typeof row.pricePerHalfDayPaise === "number"
        ? row.pricePerHalfDayPaise
        : Math.round((row.pricePerDayPaise as number) / 2),
    depositPaise: row.depositPaise as number,
    includedKmPerDay: row.includedKmPerDay as number,
    extraKmRatePaise: row.extraKmRatePaise as number,
    lateFeePerHourPaise: row.lateFeePerHourPaise as number,
    fuelRule: row.fuelRule,
    status: row.status,
    listed: row.listed,
  };
}

function readPoint(value: unknown): ShopPoint | null {
  const row = record(value);
  if (!row || typeof row.id !== "string" || typeof row.name !== "string") return null;
  return { id: row.id, name: row.name };
}

function readBlock(value: unknown): ShopBlock | null {
  const row = record(value);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.vehicleId !== "string" ||
    typeof row.from !== "string" ||
    typeof row.to !== "string"
  ) {
    return null;
  }
  return { id: row.id, vehicleId: row.vehicleId, from: row.from, to: row.to };
}

function readBooking(value: unknown): ShopBooking | null {
  const row = record(value);
  const status = bookingStatusSchema.safeParse(row?.status);
  if (
    !row ||
    !status.success ||
    typeof row.id !== "string" ||
    typeof row.pickupAt !== "string" ||
    typeof row.returnAt !== "string" ||
    typeof row.vehicleId !== "string" ||
    !whole(row.partnerPayablePaise) ||
    !whole(row.depositPaise) ||
    !whole(row.bookingFeePaise)
  ) {
    return null;
  }
  return {
    id: row.id,
    status: status.data,
    ...(typeof row.acceptBy === "string" ? { acceptBy: row.acceptBy } : {}),
    pickupAt: row.pickupAt,
    returnAt: row.returnAt,
    vehicleId: row.vehicleId,
    partnerPayablePaise: row.partnerPayablePaise as number,
    depositPaise: row.depositPaise as number,
    bookingFeePaise: row.bookingFeePaise as number,
  };
}

function readEarnings(value: unknown): ShopDesk["earnings"] | null {
  const row = record(value);
  const completed = readBucket(row?.completed);
  const open = readBucket(row?.open);
  const noShow = readBucket(row?.noShow);
  if (!completed || !open || !noShow) return null;
  return { completed, open, noShow };
}

function readBucket(value: unknown): MoneyBucket | null {
  const row = record(value);
  if (
    !row ||
    !whole(row.trips) ||
    !whole(row.commissionPaise) ||
    !whole(row.partnerPaise)
  ) {
    return null;
  }
  return {
    trips: row.trips as number,
    commissionPaise: row.commissionPaise as number,
    partnerPaise: row.partnerPaise as number,
  };
}

function whole(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value);
}

function readList<T>(value: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const rows: T[] = [];
  for (const item of value) {
    const row = read(item);
    if (!row) return null;
    rows.push(row);
  }
  return rows;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}
