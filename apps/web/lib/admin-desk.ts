export type QueueUser = { id: string; name: string; phone: string; role: string };
export type QueuePartner = {
  id: string;
  shopName: string;
  /** Which sign-up papers came in. Each opens through /admin/papers/<id>/<paper>. */
  papers: { tradeLicence: boolean; aadhaar: boolean; gst: boolean };
};
export type QueueDocument = {
  id: string;
  type: string;
  ownerType: string;
  ownerId: string;
  expiresAt: string;
};
export type QueueVehicle = {
  id: string;
  brand: string;
  model: string;
  registrationNumber?: string;
};
export type HistoryEvent = {
  from: string | null;
  to: string;
  at: string;
  reason: string;
};
export type DeskBooking = {
  id: string;
  status: string;
  customerId: string;
  partnerId: string;
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  acceptBy?: string;
  bookingFeePaise: number;
  partnerPayablePaise: number;
  history: HistoryEvent[];
};
export type DeskCase = {
  bookingId: string;
  incident: {
    kind: string;
    notes: string;
    outcome: string;
    at: string;
    photoUrl: string;
  } | null;
  dispute: {
    reason: string;
    status: string;
    resolution: string;
    refundPaise: number;
    photoUrls: string[];
  } | null;
  pickupPhotoUrls: string[];
  returnPhotoUrls: string[];
};
export type DeskRefund = {
  id: string;
  bookingId: string;
  amountPaise: number;
  reason: string;
  status: string;
};
export type DeskCoupon = {
  code: string;
  customerId: string;
  amountPaise: number;
  reason: string;
  expiresAt: string;
};
export type DeskAudit = {
  action: string;
  targetType: string;
  targetId: string;
  at: string;
  reason: string;
};
export type DeskSettings = {
  bookingFeeBps: number;
  paymentHoldMinutes: number;
  partnerAcceptMinutes: number;
  bookingGapMinutes: number;
  fullRefundCancelHours: number;
  lateCancelKeepFeeBps: number;
  noShowAfterHours: number;
  freeDateChangeMinHours: number;
  freeDateChangeCount: number;
  breakdownCallMinutes: number;
  breakdownFixHours: number;
  deliveryFeePerKmPaise: number;
  pickupReminderHours: number;
  readyReplyMinutes: number;
  handoverPhotoMin: number;
  idDocumentRetentionDays: number;
  carsEnabled: boolean;
  documentWarnDays: number[];
};
export type DeskReport = {
  bookings: { status: string; count: number }[];
  revenuePaise: number;
  cancellations: number;
  topVehicles: { vehicleId: string; trips: number; feePaise: number }[];
};
export type AdminDesk = {
  users: QueueUser[];
  partners: QueuePartner[];
  documents: QueueDocument[];
  pendingVehicles: QueueVehicle[];
  vehicles: QueueVehicle[];
  bookings: DeskBooking[];
  todayPickupIds: string[];
  todayReturnIds: string[];
  cases: DeskCase[];
  refunds: DeskRefund[];
  coupons: DeskCoupon[];
  settings: DeskSettings;
  audits: DeskAudit[];
  reports: DeskReport;
};

export function readAdminDesk(body: unknown): AdminDesk | null {
  if (!isRecord(body) || !isRecord(body.queue)) return null;
  const users = readList(body.queue.users, readUser);
  const partners = readList(body.queue.partners, readPartner);
  const documents = readList(body.queue.documents, readDocument);
  const pendingVehicles = readList(body.queue.pendingVehicles, readVehicle);
  const vehicles = readList(body.queue.vehicles, readVehicle);
  const bookings = readList(body.bookings, readBooking);
  const todayPickupIds = readStrings(body.todayPickupIds);
  const todayReturnIds = readStrings(body.todayReturnIds);
  const cases = readList(body.cases, readCase);
  const refunds = readList(body.refunds, readRefund);
  const coupons = readList(body.coupons, readCoupon);
  const settings = readSettings(body.settings);
  const audits = readList(body.audits, readAudit);
  const reports = readReport(body.reports);
  if (
    !users ||
    !partners ||
    !documents ||
    !pendingVehicles ||
    !vehicles ||
    !bookings ||
    !todayPickupIds ||
    !todayReturnIds ||
    !cases ||
    !refunds ||
    !coupons ||
    !settings ||
    !audits ||
    !reports
  ) {
    return null;
  }
  return {
    users,
    partners,
    documents,
    pendingVehicles,
    vehicles,
    bookings,
    todayPickupIds,
    todayReturnIds,
    cases,
    refunds,
    coupons,
    settings,
    audits,
    reports,
  };
}

function readUser(value: unknown): QueueUser | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.phone !== "string" ||
    typeof value.role !== "string"
  ) {
    return null;
  }
  return { id: value.id, name: value.name, phone: value.phone, role: value.role };
}

function readPartner(value: unknown): QueuePartner | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.shopName !== "string"
  ) {
    return null;
  }
  const papers = isRecord(value.papers) ? value.papers : {};
  return {
    id: value.id,
    shopName: value.shopName,
    papers: {
      tradeLicence: papers.tradeLicence === true,
      aadhaar: papers.aadhaar === true,
      gst: papers.gst === true,
    },
  };
}

function readDocument(value: unknown): QueueDocument | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.type !== "string" ||
    typeof value.ownerType !== "string" ||
    typeof value.ownerId !== "string" ||
    typeof value.expiresAt !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    type: value.type,
    ownerType: value.ownerType,
    ownerId: value.ownerId,
    expiresAt: value.expiresAt,
  };
}

function readVehicle(value: unknown): QueueVehicle | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.brand !== "string" ||
    typeof value.model !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    brand: value.brand,
    model: value.model,
    ...(typeof value.registrationNumber === "string"
      ? { registrationNumber: value.registrationNumber }
      : {}),
  };
}

function readBooking(value: unknown): DeskBooking | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.status !== "string" ||
    typeof value.customerId !== "string" ||
    typeof value.partnerId !== "string" ||
    typeof value.vehicleId !== "string" ||
    typeof value.pickupAt !== "string" ||
    typeof value.returnAt !== "string" ||
    !isInt(value.bookingFeePaise) ||
    !isInt(value.partnerPayablePaise)
  ) {
    return null;
  }
  const history = readList(value.history, readHistory);
  if (!history) return null;
  return {
    id: value.id,
    status: value.status,
    customerId: value.customerId,
    partnerId: value.partnerId,
    vehicleId: value.vehicleId,
    pickupAt: value.pickupAt,
    returnAt: value.returnAt,
    ...(typeof value.acceptBy === "string" ? { acceptBy: value.acceptBy } : {}),
    bookingFeePaise: value.bookingFeePaise,
    partnerPayablePaise: value.partnerPayablePaise,
    history,
  };
}

function readHistory(value: unknown): HistoryEvent | null {
  if (
    !isRecord(value) ||
    (value.from !== null && typeof value.from !== "string") ||
    typeof value.to !== "string" ||
    typeof value.at !== "string" ||
    typeof value.reason !== "string"
  ) {
    return null;
  }
  return { from: value.from, to: value.to, at: value.at, reason: value.reason };
}

function readCase(value: unknown): DeskCase | null {
  if (!isRecord(value) || typeof value.bookingId !== "string") return null;
  const pickupPhotoUrls = readStrings(value.pickupPhotoUrls);
  const returnPhotoUrls = readStrings(value.returnPhotoUrls);
  if (!pickupPhotoUrls || !returnPhotoUrls) return null;
  return {
    bookingId: value.bookingId,
    incident: readIncident(value.incident),
    dispute: readDispute(value.dispute),
    pickupPhotoUrls,
    returnPhotoUrls,
  };
}

function readIncident(value: unknown): DeskCase["incident"] {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.kind !== "string" ||
    typeof value.notes !== "string" ||
    typeof value.outcome !== "string" ||
    typeof value.at !== "string" ||
    typeof value.photoUrl !== "string"
  ) {
    return null;
  }
  return {
    kind: value.kind,
    notes: value.notes,
    outcome: value.outcome,
    at: value.at,
    photoUrl: value.photoUrl,
  };
}

function readDispute(value: unknown): DeskCase["dispute"] {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.reason !== "string" ||
    typeof value.status !== "string" ||
    typeof value.resolution !== "string" ||
    !isInt(value.refundPaise)
  ) {
    return null;
  }
  const photoUrls = readStrings(value.photoUrls);
  if (!photoUrls) return null;
  return {
    reason: value.reason,
    status: value.status,
    resolution: value.resolution,
    refundPaise: value.refundPaise,
    photoUrls,
  };
}

function readRefund(value: unknown): DeskRefund | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.bookingId !== "string" ||
    !isInt(value.amountPaise) ||
    typeof value.reason !== "string" ||
    typeof value.status !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    bookingId: value.bookingId,
    amountPaise: value.amountPaise,
    reason: value.reason,
    status: value.status,
  };
}

function readCoupon(value: unknown): DeskCoupon | null {
  if (
    !isRecord(value) ||
    typeof value.code !== "string" ||
    typeof value.customerId !== "string" ||
    !isInt(value.amountPaise) ||
    typeof value.reason !== "string" ||
    typeof value.expiresAt !== "string"
  ) {
    return null;
  }
  return {
    code: value.code,
    customerId: value.customerId,
    amountPaise: value.amountPaise,
    reason: value.reason,
    expiresAt: value.expiresAt,
  };
}

function readAudit(value: unknown): DeskAudit | null {
  if (
    !isRecord(value) ||
    typeof value.action !== "string" ||
    typeof value.targetType !== "string" ||
    typeof value.targetId !== "string" ||
    typeof value.at !== "string" ||
    typeof value.reason !== "string"
  ) {
    return null;
  }
  return {
    action: value.action,
    targetType: value.targetType,
    targetId: value.targetId,
    at: value.at,
    reason: value.reason,
  };
}

function readSettings(value: unknown): DeskSettings | null {
  if (!isRecord(value) || typeof value.carsEnabled !== "boolean") return null;
  const days = value.documentWarnDays;
  if (!Array.isArray(days) || days.some((day) => !isInt(day))) return null;
  const keys = [
    "bookingFeeBps",
    "paymentHoldMinutes",
    "partnerAcceptMinutes",
    "bookingGapMinutes",
    "fullRefundCancelHours",
    "lateCancelKeepFeeBps",
    "noShowAfterHours",
    "freeDateChangeMinHours",
    "freeDateChangeCount",
    "breakdownCallMinutes",
    "breakdownFixHours",
    "deliveryFeePerKmPaise",
    "pickupReminderHours",
    "readyReplyMinutes",
    "handoverPhotoMin",
    "idDocumentRetentionDays",
  ] as const;
  const numbers: Record<string, number> = {};
  for (const key of keys) {
    if (!isInt(value[key])) return null;
    numbers[key] = value[key];
  }
  return {
    ...(numbers as Omit<DeskSettings, "carsEnabled" | "documentWarnDays">),
    carsEnabled: value.carsEnabled,
    documentWarnDays: days.filter(isInt),
  };
}

function readReport(value: unknown): DeskReport | null {
  if (!isRecord(value) || !isInt(value.revenuePaise) || !isInt(value.cancellations))
    return null;
  const bookings = readList(value.bookings, (row) => {
    if (!isRecord(row) || typeof row.status !== "string" || !isInt(row.count))
      return null;
    return { status: row.status, count: row.count };
  });
  const topVehicles = readList(value.topVehicles, (row) => {
    if (
      !isRecord(row) ||
      typeof row.vehicleId !== "string" ||
      !isInt(row.trips) ||
      !isInt(row.feePaise)
    ) {
      return null;
    }
    return { vehicleId: row.vehicleId, trips: row.trips, feePaise: row.feePaise };
  });
  if (!bookings || !topVehicles) return null;
  return {
    bookings,
    revenuePaise: value.revenuePaise,
    cancellations: value.cancellations,
    topVehicles,
  };
}

function readStrings(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
    return null;
  return value.filter((item): item is string => typeof item === "string");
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
