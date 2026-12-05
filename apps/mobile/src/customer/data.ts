import {
  DRIVING_LICENCE_CONSENT,
  bookingStatusSchema,
  formatPaise,
  type BookingStatus,
} from "@drivekhom/shared";
import { ApiError, apiJson } from "@/auth/api";
import { fill, t, type MessageKey } from "@/i18n";

export type Hit = {
  id: string;
  type: string;
  brand: string;
  model: string;
  pricePerDayPaise: number;
  /** Rent for 12 hours. */
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  photoUrl: string;
  rating: number | null;
  reviewCount: number;
  distanceKm: number | null;
  partner: { id: string; shopName: string };
  pickup: {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    openingHours: OpeningHour[];
    /** The shop's own terms, one per line, written by the dealer. */
    rules: string[];
  };
};

/** day: 0 is Sunday. Times are Asia/Kolkata wall clock, "HH:MM". */
export type OpeningHour = {
  day: number;
  closed: boolean;
  opens?: string;
  closes?: string;
};

export type Shop = {
  id: string;
  shopName: string;
  phone: string;
  rating: number | null;
  reviewCount: number;
  vehicles: Hit[];
  pickups: Hit["pickup"][];
};

export type PriceLine = { label: string; detail: string; paise: number };

export type Trip = {
  id: string;
  status: BookingStatus;
  pickupAt: string;
  returnAt: string;
  vehicleId: string;
  partnerId: string;
  pendingFeePaise?: number;
  price: { lines: PriceLine[]; payNowPaise: number; payAtPickupPaise: number };
  history: { to: BookingStatus; at: string; reason: string }[];
  /** The review once sent. The review card is then read-only. */
  review: { rating: number; comment: string } | null;
};

export type Order = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
};

export type MobileNotification = {
  id: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
};

export async function searchVehicles(query: {
  pickupAt: string;
  returnAt: string;
  type?: string;
  latitude?: number;
  longitude?: number;
  locality?: string;
}): Promise<Hit[]> {
  const params = new URLSearchParams({
    pickupAt: query.pickupAt,
    returnAt: query.returnAt,
    sort: "nearest",
  });
  if (query.type) params.set("type", query.type);
  if (query.latitude != null && query.longitude != null) {
    params.set("latitude", String(query.latitude));
    params.set("longitude", String(query.longitude));
  }
  if (query.locality) params.set("locality", query.locality);
  const json = await apiJson(`/search?${params.toString()}`, { method: "GET" });
  const body = record(json);
  if (!body || !Array.isArray(body.vehicles))
    throw new ApiError(t("somethingWrong"), 200);
  return body.vehicles.map(readHit);
}

export async function loadVehicle(id: string): Promise<Hit> {
  return readHit(await apiJson(`/vehicles/${id}`, { method: "GET" }));
}

export async function loadShop(id: string): Promise<Shop> {
  const body = record(await apiJson(`/partners/${id}`, { method: "GET" }));
  if (!body || typeof body.shopName !== "string" || !Array.isArray(body.vehicles)) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  return {
    id,
    shopName: body.shopName,
    phone: typeof body.phone === "string" ? body.phone : "",
    rating: typeof body.rating === "number" ? body.rating : null,
    reviewCount: typeof body.reviewCount === "number" ? body.reviewCount : 0,
    vehicles: body.vehicles.map(readHit),
    pickups: Array.isArray(body.pickupPoints) ? body.pickupPoints.map(readPickup) : [],
  };
}

export type DeliveryPoint = { latitude: number; longitude: number };

export async function quoteTrip(input: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  delivery?: DeliveryPoint;
}): Promise<{ lines: PriceLine[]; payNowPaise: number; payAtPickupPaise: number }> {
  const json = await apiJson("/bookings/quote", {
    method: "POST",
    auth: true,
    body: input,
  });
  const body = record(json);
  const price = readPrice(body?.price ?? json);
  if (!price) throw new ApiError(t("somethingWrong"), 200);
  return price;
}

export async function createTrip(input: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  delivery?: DeliveryPoint;
}): Promise<{ id: string; order: Order | null }> {
  const json = await apiJson("/bookings", { method: "POST", auth: true, body: input });
  const body = record(json);
  if (!body || typeof body.id !== "string") throw new ApiError(t("somethingWrong"), 201);
  return { id: body.id, order: readOrder(body.razorpay) };
}

export async function loadTrip(id: string): Promise<Trip> {
  return readTrip(await apiJson(`/bookings/${id}`, { method: "GET", auth: true }));
}

export async function loadTrips(): Promise<
  {
    id: string;
    status: BookingStatus;
    pickupAt: string;
    returnAt: string;
    vehicleId: string;
    partnerId: string;
    payNowPaise: number;
    payAtPickupPaise: number;
  }[]
> {
  const json = await apiJson("/bookings", { method: "GET", auth: true });
  const body = record(json);
  if (!body || !Array.isArray(body.bookings))
    throw new ApiError(t("somethingWrong"), 200);
  return body.bookings.map((row) => {
    const trip = readTrip(row);
    return {
      id: trip.id,
      status: trip.status,
      pickupAt: trip.pickupAt,
      returnAt: trip.returnAt,
      vehicleId: trip.vehicleId,
      partnerId: trip.partnerId,
      payNowPaise: trip.price.payNowPaise,
      payAtPickupPaise: trip.price.payAtPickupPaise,
    };
  });
}

export async function orderFor(id: string): Promise<Order> {
  const order = readOrder(
    await apiJson(`/bookings/${id}/payment-order`, { method: "POST", auth: true }),
  );
  if (!order) throw new ApiError(t("somethingWrong"), 200);
  return order;
}

export async function pickupCode(id: string): Promise<string> {
  const body = record(
    await apiJson(`/bookings/${id}/handover-code`, { method: "POST", auth: true }),
  );
  if (!body || typeof body.code !== "string")
    throw new ApiError(t("somethingWrong"), 200);
  return body.code;
}

export async function cancelTrip(id: string): Promise<string> {
  const body = record(
    await apiJson(`/bookings/${id}/cancel`, { method: "POST", auth: true }),
  );
  const refund = body && typeof body.refundPaise === "number" ? body.refundPaise : 0;
  if (refund > 0) return fill(t("refunded"), { amount: formatPaise(refund) });
  return t("cancelled");
}

export async function extendTrip(id: string, returnAt: string): Promise<Order | null> {
  const body = record(
    await apiJson(`/bookings/${id}/extension`, {
      method: "POST",
      auth: true,
      body: { returnAt },
    }),
  );
  return body ? readOrder(body.razorpay) : null;
}

export async function loadNotifications(): Promise<MobileNotification[]> {
  const body = record(await apiJson("/notifications", { method: "GET", auth: true }));
  if (!body || !Array.isArray(body.notifications)) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  return body.notifications.flatMap((row) => {
    const note = record(row);
    if (!note) return [];
    if (
      typeof note.id !== "string" ||
      typeof note.title !== "string" ||
      typeof note.body !== "string" ||
      typeof note.href !== "string" ||
      typeof note.read !== "boolean" ||
      typeof note.createdAt !== "string"
    ) {
      return [];
    }
    return [
      {
        id: note.id,
        title: note.title,
        body: note.body,
        href: note.href,
        read: note.read,
        createdAt: note.createdAt,
      },
    ];
  });
}

export async function markNotificationsRead(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await apiJson("/notifications/read", {
    method: "POST",
    auth: true,
    body: { ids: ids.slice(0, 30) },
  });
}

export async function sendSos(
  id: string,
  point: { latitude: number; longitude: number },
): Promise<void> {
  await apiJson(`/bookings/${id}/sos`, { method: "POST", auth: true, body: point });
}

export async function sendHelp(
  id: string,
  point: { latitude: number; longitude: number },
  photoKey: string,
): Promise<void> {
  await apiJson(`/bookings/${id}/breakdown`, {
    method: "POST",
    auth: true,
    body: { ...point, photoKey },
  });
}

export async function loadBill(
  id: string,
): Promise<{ lines: { label: string; paise: number }[] } | null> {
  try {
    const body = record(
      await apiJson(`/bookings/${id}/bill`, { method: "GET", auth: true }),
    );
    if (!body || !Array.isArray(body.lines)) return null;
    return {
      lines: body.lines.flatMap((line) => {
        const row = record(line);
        if (!row || typeof row.label !== "string" || typeof row.paise !== "number")
          return [];
        return [{ label: row.label, paise: row.paise }];
      }),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function decideBill(
  id: string,
  accept: boolean,
  reason: string,
): Promise<void> {
  await apiJson(`/bookings/${id}/bill`, {
    method: "POST",
    auth: true,
    body: accept
      ? { decision: "accept", depositRefundConfirmed: true }
      : { decision: "dispute", reason },
  });
}

export async function sendReview(
  id: string,
  rating: number,
  comment: string,
): Promise<void> {
  await apiJson(`/bookings/${id}/review`, {
    method: "POST",
    auth: true,
    body: { rating, comment },
  });
}

export async function saveLicence(input: {
  fileKey: string;
  contentType: string;
  expiresAt: string;
  vehicleTypes: string[];
}): Promise<void> {
  await apiJson("/documents/driving-licence", {
    method: "POST",
    auth: true,
    body: { ...input, consentPurpose: DRIVING_LICENCE_CONSENT },
  });
}

function readHit(value: unknown): Hit {
  const row = record(value);
  const partner = record(row?.partner);
  const pickup = readPickup(row?.pickupPoint);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.brand !== "string" ||
    typeof row.model !== "string" ||
    typeof row.pricePerDayPaise !== "number" ||
    !partner ||
    typeof partner.id !== "string" ||
    typeof partner.shopName !== "string"
  ) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  const photos = Array.isArray(row.photos) ? row.photos : [];
  const first = record(photos[0]);
  return {
    id: row.id,
    type: typeof row.type === "string" ? row.type : "",
    brand: row.brand,
    model: row.model,
    pricePerDayPaise: row.pricePerDayPaise,
    pricePerHalfDayPaise:
      typeof row.pricePerHalfDayPaise === "number"
        ? row.pricePerHalfDayPaise
        : Math.round(row.pricePerDayPaise / 2),
    depositPaise: typeof row.depositPaise === "number" ? row.depositPaise : 0,
    includedKmPerDay: typeof row.includedKmPerDay === "number" ? row.includedKmPerDay : 0,
    extraKmRatePaise: typeof row.extraKmRatePaise === "number" ? row.extraKmRatePaise : 0,
    lateFeePerHourPaise:
      typeof row.lateFeePerHourPaise === "number" ? row.lateFeePerHourPaise : 0,
    fuelRule: typeof row.fuelRule === "string" ? row.fuelRule : "",
    photoUrl: first && typeof first.url === "string" ? first.url : "",
    rating: typeof row.rating === "number" ? row.rating : null,
    reviewCount: typeof row.reviewCount === "number" ? row.reviewCount : 0,
    distanceKm: typeof row.distanceKm === "number" ? row.distanceKm : null,
    partner: { id: partner.id, shopName: partner.shopName },
    pickup,
  };
}

function readPickup(value: unknown): Hit["pickup"] {
  const row = record(value);
  if (
    !row ||
    typeof row.name !== "string" ||
    typeof row.latitude !== "number" ||
    typeof row.longitude !== "number"
  ) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  return {
    name: row.name,
    address: typeof row.address === "string" ? row.address : "",
    latitude: row.latitude,
    longitude: row.longitude,
    openingHours: readHours(row.openingHours),
    rules: Array.isArray(row.rules)
      ? row.rules.filter((rule): rule is string => typeof rule === "string")
      : [],
  };
}

function readHours(value: unknown): OpeningHour[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const hour = record(item);
    if (!hour || typeof hour.day !== "number" || typeof hour.closed !== "boolean")
      return [];
    return [
      {
        day: hour.day,
        closed: hour.closed,
        opens: typeof hour.opens === "string" ? hour.opens : undefined,
        closes: typeof hour.closes === "string" ? hour.closes : undefined,
      },
    ];
  });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Open · Closes 8 PM", "Closed · Opens 9 AM", or null when hours are unknown. */
export function openNow(
  hours: readonly OpeningHour[],
  now = new Date(),
): { open: boolean; text: string } | null {
  if (hours.length === 0) return null;
  const wall = new Date(now.getTime() + 330 * 60 * 1000);
  const day = wall.getUTCDay();
  const minutes = wall.getUTCHours() * 60 + wall.getUTCMinutes();
  const toMinutes = (hhmm?: string) => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const label = (hhmm: string) => {
    const total = toMinutes(hhmm) ?? 0;
    const h = Math.floor(total / 60);
    const m = total % 60;
    const suffix = h < 12 ? "AM" : "PM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0
      ? `${h12} ${suffix}`
      : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
  };
  const today = hours.find((hour) => hour.day === day);
  const opens = toMinutes(today?.opens);
  const closes = toMinutes(today?.closes);
  if (today && !today.closed && opens != null && closes != null) {
    if (minutes >= opens && minutes < closes) {
      return {
        open: true,
        text: fill(t("closesAt"), { time: label(today.closes ?? "") }),
      };
    }
    if (minutes < opens) {
      return {
        open: false,
        text: fill(t("opensAt"), { time: label(today.opens ?? "") }),
      };
    }
  }
  for (let step = 1; step <= 7; step += 1) {
    const next = hours.find((hour) => hour.day === (day + step) % 7);
    if (next && !next.closed && next.opens) {
      return {
        open: false,
        text:
          step === 1
            ? fill(t("opensTomorrow"), { time: label(next.opens) })
            : fill(t("opensOn"), {
                day: WEEKDAYS[next.day] ?? "",
                time: label(next.opens),
              }),
      };
    }
  }
  return { open: false, text: "" };
}

function readTrip(value: unknown): Trip {
  const row = record(value);
  const status = bookingStatusSchema.safeParse(row?.status);
  const price = readPrice(row?.price);
  if (
    !row ||
    !status.success ||
    !price ||
    typeof row.id !== "string" ||
    typeof row.pickupAt !== "string" ||
    typeof row.returnAt !== "string" ||
    typeof row.vehicleId !== "string" ||
    typeof row.partnerId !== "string"
  ) {
    throw new ApiError(t("somethingWrong"), 200);
  }
  const history = Array.isArray(row.history) ? row.history : [];
  return {
    id: row.id,
    status: status.data,
    pickupAt: row.pickupAt,
    returnAt: row.returnAt,
    vehicleId: row.vehicleId,
    partnerId: row.partnerId,
    pendingFeePaise:
      typeof row.pendingFeePaise === "number" ? row.pendingFeePaise : undefined,
    price,
    review: readReview(row.review),
    history: history.flatMap((event) => {
      const item = record(event);
      const to = bookingStatusSchema.safeParse(item?.to);
      if (!item || !to.success || typeof item.at !== "string") return [];
      return [
        {
          to: to.data,
          at: item.at,
          reason: typeof item.reason === "string" ? item.reason : "",
        },
      ];
    }),
  };
}

function readReview(value: unknown): Trip["review"] {
  const row = record(value);
  if (!row || typeof row.rating !== "number" || row.rating < 1 || row.rating > 5) return null;
  return { rating: row.rating, comment: typeof row.comment === "string" ? row.comment : "" };
}

function readPrice(value: unknown): Trip["price"] | null {
  const row = record(value);
  if (!row || !Array.isArray(row.lines)) return null;
  if (typeof row.payNowPaise !== "number" || typeof row.payAtPickupPaise !== "number")
    return null;
  const lines: PriceLine[] = [];
  for (const line of row.lines) {
    const item = record(line);
    if (
      !item ||
      typeof item.label !== "string" ||
      typeof item.detail !== "string" ||
      typeof item.paise !== "number"
    ) {
      return null;
    }
    lines.push({ label: item.label, detail: item.detail, paise: item.paise });
  }
  return { lines, payNowPaise: row.payNowPaise, payAtPickupPaise: row.payAtPickupPaise };
}

function readOrder(value: unknown): Order | null {
  const row = record(value);
  if (
    !row ||
    typeof row.keyId !== "string" ||
    typeof row.orderId !== "string" ||
    typeof row.amountPaise !== "number" ||
    row.currency !== "INR"
  ) {
    return null;
  }
  return {
    keyId: row.keyId,
    orderId: row.orderId,
    amountPaise: row.amountPaise,
    currency: "INR",
  };
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

const STATUS_KEYS: Record<BookingStatus, MessageKey> = {
  PAYMENT_PENDING: "statusPaymentPending",
  REQUESTED: "statusRequested",
  CONFIRMED: "statusConfirmed",
  ON_TRIP: "statusOnTrip",
  RETURNED: "statusReturned",
  COMPLETED: "statusCompleted",
  EXPIRED: "statusExpired",
  REJECTED: "statusRejected",
  CANCELLED: "statusCancelled",
  NO_SHOW: "statusNoShow",
  INCIDENT: "statusIncident",
  DISPUTED: "statusDisputed",
};

export function statusText(status: BookingStatus): string {
  return t(STATUS_KEYS[status]);
}

/** Colour of the status pill: green when going ahead, red when stopped. */
export function statusTone(status: BookingStatus): "blue" | "ok" | "danger" | "muted" {
  if (status === "CONFIRMED" || status === "ON_TRIP" || status === "COMPLETED")
    return "ok";
  if (status === "INCIDENT" || status === "DISPUTED" || status === "NO_SHOW")
    return "danger";
  if (status === "CANCELLED" || status === "EXPIRED" || status === "REJECTED")
    return "muted";
  return "blue";
}
