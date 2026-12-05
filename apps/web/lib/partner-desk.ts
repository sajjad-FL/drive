export type DeskVehicle = {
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
  pricePerHalfDayPaise: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: string;
  status: string;
  listed: boolean;
};

export type DeskHour = { day: number; closed: boolean; opens?: string; closes?: string };

export type DeskPoint = {
  id: string;
  name: string;
  address: string;
  longitude: number;
  latitude: number;
  openingHours: DeskHour[];
  rules: string[];
};

export type DeskBlock = { id: string; vehicleId: string; from: string; to: string };

export type DeskDocument = {
  id: string;
  ownerType: string;
  ownerId: string;
  type: string;
  expiresAt: string;
  reviewStatus: string;
  warning: "ok" | "soon" | "expired";
};

export type DeskBooking = {
  id: string;
  status: string;
  acceptBy?: string;
  pickupAt: string;
  returnAt: string;
  vehicleId: string;
  partnerPayablePaise: number;
  depositPaise: number;
  bookingFeePaise: number;
  /** Only on bookings still in play: who booked and how to reach them. */
  customerName?: string;
  customerPhone?: string;
};

export type DeskReview = { rating: number; comment: string; vehicleId: string };

export type MoneyBucket = {
  trips: number;
  commissionPaise: number;
  partnerPaise: number;
};

export type Desk = {
  shopName: string;
  shopPhoto: string;
  /** "approved" once an admin has checked the shop. Vehicles show to customers only then. */
  shopStatus: "pending" | "approved" | "rejected" | "suspended";
  vehicles: DeskVehicle[];
  pickups: DeskPoint[];
  blocks: DeskBlock[];
  documents: DeskDocument[];
  bookings: DeskBooking[];
  reviews: DeskReview[];
  handoverPhotoMin: number;
  earnings: { completed: MoneyBucket; open: MoneyBucket; noShow: MoneyBucket };
};

export function readDesk(body: unknown): Desk | null {
  if (!isRecord(body) || typeof body.shopName !== "string") return null;
  const vehicles = readList(body.vehicles, readVehicle);
  const pickups = readList(body.pickups, readPoint);
  const blocks = readList(body.blocks, readBlock);
  const documents = readList(body.documents, readDocument);
  const bookings = readList(body.bookings, readBooking);
  const reviews = readList(body.reviews, readReview);
  const earnings = readEarnings(body.earnings);
  if (
    !vehicles ||
    !pickups ||
    !blocks ||
    !documents ||
    !bookings ||
    !reviews ||
    !earnings ||
    typeof body.handoverPhotoMin !== "number"
  ) {
    return null;
  }
  const shopStatus =
    body.shopStatus === "approved" ||
    body.shopStatus === "rejected" ||
    body.shopStatus === "suspended"
      ? body.shopStatus
      : "pending";
  return {
    shopName: body.shopName,
    shopPhoto: typeof body.shopPhoto === "string" ? body.shopPhoto : "",
    shopStatus,
    vehicles,
    pickups,
    blocks,
    documents,
    bookings,
    reviews,
    handoverPhotoMin: body.handoverPhotoMin,
    earnings,
  };
}

function readVehicle(value: unknown): DeskVehicle | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.pickupPointId !== "string" ||
    typeof value.type !== "string" ||
    typeof value.brand !== "string" ||
    typeof value.model !== "string" ||
    typeof value.registrationNumber !== "string" ||
    !Array.isArray(value.photos) ||
    value.photos.some((photo) => typeof photo !== "string") ||
    !isInt(value.pricePerHourPaise) ||
    !isInt(value.pricePerDayPaise) ||
    !isInt(value.pricePerWeekPaise) ||
    !isInt(value.depositPaise) ||
    !isInt(value.includedKmPerDay) ||
    !isInt(value.extraKmRatePaise) ||
    !isInt(value.lateFeePerHourPaise) ||
    typeof value.fuelRule !== "string" ||
    typeof value.status !== "string" ||
    typeof value.listed !== "boolean"
  ) {
    return null;
  }
  return {
    id: value.id,
    pickupPointId: value.pickupPointId,
    type: value.type,
    brand: value.brand,
    model: value.model,
    registrationNumber: value.registrationNumber,
    photos: value.photos.filter((photo): photo is string => typeof photo === "string"),
    pricePerHourPaise: value.pricePerHourPaise,
    pricePerDayPaise: value.pricePerDayPaise,
    pricePerWeekPaise: value.pricePerWeekPaise,
    pricePerHalfDayPaise: isInt(value.pricePerHalfDayPaise)
      ? value.pricePerHalfDayPaise
      : Math.round(value.pricePerDayPaise / 2),
    depositPaise: value.depositPaise,
    includedKmPerDay: value.includedKmPerDay,
    extraKmRatePaise: value.extraKmRatePaise,
    lateFeePerHourPaise: value.lateFeePerHourPaise,
    fuelRule: value.fuelRule,
    status: value.status,
    listed: value.listed,
  };
}

function readPoint(value: unknown): DeskPoint | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.address !== "string" ||
    typeof value.longitude !== "number" ||
    typeof value.latitude !== "number" ||
    !Array.isArray(value.openingHours)
  ) {
    return null;
  }
  const openingHours: DeskHour[] = [];
  for (const hour of value.openingHours) {
    if (
      !isRecord(hour) ||
      typeof hour.day !== "number" ||
      typeof hour.closed !== "boolean"
    ) {
      return null;
    }
    openingHours.push({
      day: hour.day,
      closed: hour.closed,
      ...(typeof hour.opens === "string" ? { opens: hour.opens } : {}),
      ...(typeof hour.closes === "string" ? { closes: hour.closes } : {}),
    });
  }
  return {
    id: value.id,
    name: value.name,
    address: value.address,
    longitude: value.longitude,
    latitude: value.latitude,
    openingHours,
    rules: Array.isArray(value.rules)
      ? value.rules.filter((rule): rule is string => typeof rule === "string")
      : [],
  };
}

function readBlock(value: unknown): DeskBlock | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.vehicleId !== "string" ||
    typeof value.from !== "string" ||
    typeof value.to !== "string"
  ) {
    return null;
  }
  return { id: value.id, vehicleId: value.vehicleId, from: value.from, to: value.to };
}

function readDocument(value: unknown): DeskDocument | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.ownerType !== "string" ||
    typeof value.ownerId !== "string" ||
    typeof value.type !== "string" ||
    typeof value.expiresAt !== "string" ||
    typeof value.reviewStatus !== "string" ||
    (value.warning !== "ok" && value.warning !== "soon" && value.warning !== "expired")
  ) {
    return null;
  }
  return {
    id: value.id,
    ownerType: value.ownerType,
    ownerId: value.ownerId,
    type: value.type,
    expiresAt: value.expiresAt,
    reviewStatus: value.reviewStatus,
    warning: value.warning,
  };
}

function readBooking(value: unknown): DeskBooking | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.status !== "string" ||
    typeof value.pickupAt !== "string" ||
    typeof value.returnAt !== "string" ||
    typeof value.vehicleId !== "string" ||
    !isInt(value.partnerPayablePaise) ||
    !isInt(value.depositPaise) ||
    !isInt(value.bookingFeePaise)
  ) {
    return null;
  }
  return {
    id: value.id,
    status: value.status,
    ...(typeof value.acceptBy === "string" ? { acceptBy: value.acceptBy } : {}),
    pickupAt: value.pickupAt,
    returnAt: value.returnAt,
    vehicleId: value.vehicleId,
    partnerPayablePaise: value.partnerPayablePaise,
    depositPaise: value.depositPaise,
    bookingFeePaise: value.bookingFeePaise,
    ...(typeof value.customerName === "string" ? { customerName: value.customerName } : {}),
    ...(typeof value.customerPhone === "string" ? { customerPhone: value.customerPhone } : {}),
  };
}

function readReview(value: unknown): DeskReview | null {
  if (
    !isRecord(value) ||
    typeof value.rating !== "number" ||
    typeof value.comment !== "string" ||
    typeof value.vehicleId !== "string"
  ) {
    return null;
  }
  return { rating: value.rating, comment: value.comment, vehicleId: value.vehicleId };
}

function readEarnings(value: unknown): Desk["earnings"] | null {
  if (!isRecord(value)) return null;
  const completed = readBucket(value.completed);
  const open = readBucket(value.open);
  const noShow = readBucket(value.noShow);
  if (!completed || !open || !noShow) return null;
  return { completed, open, noShow };
}

function readBucket(value: unknown): MoneyBucket | null {
  if (
    !isRecord(value) ||
    !isInt(value.trips) ||
    !isInt(value.commissionPaise) ||
    !isInt(value.partnerPaise)
  ) {
    return null;
  }
  return {
    trips: value.trips,
    commissionPaise: value.commissionPaise,
    partnerPaise: value.partnerPaise,
  };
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

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The desk's views, in side-menu order. The first one opens by default. */
export const PARTNER_VIEWS = [
  { id: "requests", label: "Dashboard" },
  { id: "bookings", label: "Bookings" },
  { id: "calendar", label: "Calendar" },
  { id: "vehicles", label: "Vehicles" },
  { id: "pickups", label: "Pickup points" },
  { id: "documents", label: "Documents" },
  { id: "handover", label: "Handover" },
  { id: "returns", label: "Return" },
  { id: "earnings", label: "Earnings" },
  { id: "reviews", label: "Reviews" },
  { id: "profile", label: "Store profile" },
  { id: "settings", label: "Settings" },
] as const;

export type PartnerView = (typeof PARTNER_VIEWS)[number]["id"];

export function readView(value: unknown): PartnerView {
  return PARTNER_VIEWS.find((view) => view.id === value)?.id ?? "requests";
}
