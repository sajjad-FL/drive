import type { BookingStatus } from "@drivekhom/shared";
import type { BookingState } from "./booking-status.js";
import type { OwnedPaper } from "./availability.js";
import type { PriceQuote } from "./price.js";

export type PriceSettings = {
  bookingFeeBps: number;
  paymentHoldMinutes: number;
  partnerAcceptMinutes: number;
  bookingGapMinutes: number;
  fullRefundCancelHours: number;
  lateCancelKeepFeeBps: number;
  freeDateChangeMinHours: number;
  freeDateChangeCount: number;
  breakdownCallMinutes: number;
  breakdownFixHours: number;
  noShowAfterHours: number;
  handoverPhotoMin: number;
  documentWarnDays: number[];
  idDocumentRetentionDays: number;
  pickupReminderHours: number;
  readyReplyMinutes: number;
  deliveryFeePerKmPaise: number;
  carsEnabled: boolean;
};

export type BookableVehicle = {
  id: string;
  partnerId: string;
  pickupPointId: string;
  type: string;
  status: string;
  listed: boolean;
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise?: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
};

export type ShopPartner = {
  id: string;
  userId: string;
  verificationStatus: string;
  warningCount?: number;
};

export type ShopHour = {
  day: number;
  closed: boolean;
  opens?: string;
  closes?: string;
};

export type ShopPickup = {
  id: string;
  partnerId: string;
  latitude: number;
  longitude: number;
  openingHours: ShopHour[];
};

export type LicenceView = {
  userId: string;
  vehicleTypes: string[];
  reviewStatus: string;
  expiresAt: Date;
};

export type PriceSnapshot = {
  rentPaise: number;
  deliveryFeePaise: number;
  bookingFeePaise: number;
  partnerPayablePaise: number;
  depositPaise: number;
  rentWeeks: number;
  rentDays: number;
  rentHours: number;
  deliveryDistanceMetres: number;
  deliveryFeePerKmPaise: number;
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise?: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  includedKmPerDay: number;
  bookingFeeBps: number;
  currency: "INR";
};

export type StoredBooking = BookingState & {
  id: string;
  customerId: string;
  partnerId: string;
  vehicleId: string;
  pickupPointId: string;
  pickupAt: Date;
  returnAt: Date;
  priceSnapshot: PriceSnapshot;
  holdExpiresAt?: Date;
  acceptBy?: Date;
  readyConfirmedAt?: Date;
  dateChangesUsed: number;
  handoverCode?: HandoverCode;
  pendingExtension?: { returnAt: Date; feePaise: number };
};

export type HandoverCode = {
  iv: string;
  tag: string;
  ciphertext: string;
  expiresAt: Date;
  attempts: number;
  usedAt?: Date;
};

export type HandoverDamage = {
  description: string;
  amountPaise: number;
  photoKeys: string[];
};

export type StoredHandover = {
  id: string;
  bookingId: string;
  kind: "pickup" | "return";
  actorId: string;
  at: Date;
  odometerKm: number;
  fuelNote: string;
  photoKeys: string[];
  licenceSeen: boolean;
  balancePaise: number;
  depositPaise: number;
  drivenKm: number;
  includedKm: number;
  extraKm: number;
  extraKmPaise: number;
  lateHours: number;
  lateFeePaise: number;
  damagePaise: number;
  damage: HandoverDamage[];
};

export type StoredLock = {
  id: string;
  vehicleId: string;
  bookingId?: string;
  from: Date;
  to: Date;
  expiresAt: Date;
  purpose: "payment_hold" | "reserved" | "blocked";
};

export type Occupancy = {
  bookings: { id: string; status: string; pickupAt: Date; returnAt: Date }[];
  locks: {
    bookingId?: string;
    purpose: string;
    from: Date;
    to: Date;
    expiresAt: Date;
  }[];
};

export type IncidentKind = "breakdown" | "damage" | "sos";
export type IncidentOutcome = "pending" | "fixed" | "replacement" | "unused_time_refund";

export type StoredIncident = {
  id: string;
  bookingId: string;
  reportedBy: string;
  kind: IncidentKind;
  at: Date;
  latitude: number;
  longitude: number;
  photoKey: string;
  partnerCalledAt?: Date;
  resolvedAt?: Date;
  outcome: IncidentOutcome;
  notes: string;
  unusedFeePaise: number;
  unusedPartnerPaise: number;
  replacementVehicleId?: string;
};

export type StoredDispute = {
  id: string;
  bookingId: string;
  openedBy: string;
  reason: string;
  status: "open" | "resolved";
  evidenceKeys: string[];
  resolution: string;
  decidedBy?: string;
  refundPaise: number;
};

export type StoredReview = {
  id: string;
  bookingId: string;
  customerId: string;
  partnerId: string;
  vehicleId: string;
  rating: number;
  comment: string;
};

export type AdminSnapshot = {
  bookings: StoredBooking[];
  incidents: StoredIncident[];
  disputes: StoredDispute[];
  handovers: StoredHandover[];
  refunds: {
    id: string;
    bookingId: string;
    amountPaise: number;
    reason: string;
    status: string;
  }[];
  coupons: {
    code: string;
    customerId: string;
    amountPaise: number;
    reason: string;
    expiresAt: Date;
    sourceBookingId?: string;
    redeemedAt?: Date;
  }[];
};

export interface BookingOps {
  settings(): Promise<PriceSettings>;
  saveSettings(next: PriceSettings): Promise<void>;
  adminSnapshot(): Promise<AdminSnapshot>;
  vehicle(id: string): Promise<BookableVehicle | null>;
  partner(id: string): Promise<ShopPartner | null>;
  pickup(id: string): Promise<ShopPickup | null>;
  papers(vehicleId: string, partnerId: string): Promise<OwnedPaper[]>;
  licences(userId: string): Promise<LicenceView[]>;
  occupancy(vehicleId: string): Promise<Occupancy>;
  expireHolds(vehicleId: string, now: Date): Promise<void>;
  touchVehicle(vehicleId: string): Promise<void>;
  booking(id: string): Promise<StoredBooking | null>;
  bookingsForCustomer(customerId: string): Promise<StoredBooking[]>;
  bookingsForPartner(partnerId: string): Promise<StoredBooking[]>;
  insertBooking(booking: Omit<StoredBooking, "id">): Promise<StoredBooking>;
  saveBooking(booking: StoredBooking): Promise<void>;
  insertLock(lock: Omit<StoredLock, "id">): Promise<void>;
  locksForBooking(bookingId: string): Promise<StoredLock[]>;
  saveLock(lock: StoredLock): Promise<void>;
  deleteLocks(bookingId: string): Promise<void>;
  insertPayment(input: { bookingId: string; amountPaise: number }): Promise<void>;
  insertRefund(input: {
    bookingId: string;
    amountPaise: number;
    reason: string;
    paymentId?: string;
  }): Promise<void>;
  refundedPaise(bookingId: string): Promise<number>;
  warnPartner(partnerId: string): Promise<number>;
  insertCoupon(input: {
    customerId: string;
    amountPaise: number;
    reason: string;
    expiresAt: Date;
    sourceBookingId?: string;
    code: string;
  }): Promise<void>;
  pendingIncident(bookingId: string, kind?: IncidentKind): Promise<StoredIncident | null>;
  insertIncident(incident: Omit<StoredIncident, "id">): Promise<StoredIncident>;
  saveIncident(incident: StoredIncident): Promise<void>;
  openDispute(bookingId: string): Promise<StoredDispute | null>;
  insertDispute(dispute: Omit<StoredDispute, "id">): Promise<StoredDispute>;
  saveDispute(dispute: StoredDispute): Promise<void>;
  insertReview(review: Omit<StoredReview, "id">): Promise<void>;
  reviewsForPartner(partnerId: string): Promise<StoredReview[]>;
  /** The one review a booking can have, or null. */
  reviewForBooking(bookingId: string): Promise<StoredReview | null>;
  handovers(bookingId: string): Promise<StoredHandover[]>;
  insertHandover(handover: Omit<StoredHandover, "id">): Promise<StoredHandover>;
}

export interface BookingStore {
  transaction<T>(work: (ops: BookingOps) => Promise<T>): Promise<T>;
}

export type BookingView = {
  id: string;
  status: BookingStatus;
  holdExpiresAt?: Date;
  acceptBy?: Date;
  readyConfirmedAt?: Date;
  pickupAt: Date;
  returnAt: Date;
  price: PriceQuote;
};
