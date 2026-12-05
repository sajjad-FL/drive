import { bookingFeePaise } from "./money.js";

const HOUR_MS = 60 * 60 * 1000;
const HOURS_PER_HALF_DAY = 12;
const EARTH_METRES = 6_371_000;

export type PriceLine = {
  code: "rent" | "delivery" | "booking_fee" | "partner_payable" | "deposit";
  label: string;
  detail: string;
  paise: number;
};

export type PriceQuote = {
  lines: PriceLine[];
  rentPaise: number;
  deliveryFeePaise: number;
  bookingFeePaise: number;
  partnerPayablePaise: number;
  depositPaise: number;
  payNowPaise: number;
  payAtPickupPaise: number;
  rentWeeks: number;
  rentDays: number;
  rentHours: number;
  deliveryDistanceMetres: number;
};

export function distanceMetres(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const lat1 = radians(from.latitude);
  const lat2 = radians(to.latitude);
  const dLat = radians(to.latitude - from.latitude);
  const dLng = radians(to.longitude - from.longitude);
  const chord =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_METRES * Math.asin(Math.min(1, Math.sqrt(chord))));
}

/** Rent, delivery, booking fee, partner balance, and deposit. All paise are integers. */
export function quotePrice(input: {
  pickupAt: Date;
  returnAt: Date;
  pricePerDayPaise: number;
  /** A shop's own price for 12 hours. Without one, half the day price. */
  pricePerHalfDayPaise?: number;
  depositPaise: number;
  distanceMetres: number;
  bookingFeeBps: number;
  deliveryFeePerKmPaise: number;
}): PriceQuote {
  assertPaise(input.pricePerDayPaise, "Daily rate");
  const halfDayPaise = halfDayPrice(input);
  assertPaise(halfDayPaise, "Half-day rate");
  assertPaise(input.depositPaise, "Deposit");
  assertPaise(input.deliveryFeePerKmPaise, "Delivery rate");
  if (!Number.isInteger(input.distanceMetres) || input.distanceMetres < 0) {
    throw new Error("Distance must be a whole number of metres");
  }
  const hours = billableHours(input.pickupAt, input.returnAt);
  const rent = halfDayRent(hours, input.pricePerDayPaise, halfDayPaise);
  const deliveryFeePaise = Math.round(
    (input.distanceMetres * input.deliveryFeePerKmPaise) / 1000,
  );
  const fee = bookingFeePaise(rent.rentPaise, input.bookingFeeBps);
  const partnerPayablePaise = rent.rentPaise - fee + deliveryFeePaise;
  // The advance is part of what the shop is paid, so it can never be more than that.
  const advancePaise = Math.min(input.depositPaise, partnerPayablePaise);
  const lines: PriceLine[] = [
    { code: "rent", label: "Rent", detail: rentDetail(rent), paise: rent.rentPaise },
    {
      code: "delivery",
      label: "Delivery",
      detail:
        input.distanceMetres === 0
          ? "Collect at the shop"
          : `${kmText(input.distanceMetres)} km`,
      paise: deliveryFeePaise,
    },
    // With no booking fee (no payments in the app) the customer pays the dealer
    // everything, as the two agree on the phone.
    ...(fee > 0
      ? [
          { code: "booking_fee" as const, label: "Booking fee", detail: "Pay now", paise: fee },
          {
            code: "partner_payable" as const,
            label: "Pay the partner at handover",
            detail: "Rest of the rent and the delivery",
            paise: partnerPayablePaise,
          },
        ]
      : [
          {
            code: "partner_payable" as const,
            label: "Pay the dealer",
            detail: "Rent and delivery. The dealer may ask for an advance",
            paise: partnerPayablePaise,
          },
        ]),
    // The shop's advance holds the vehicle. It is part of the rent above, not added to it,
    // and it is not refunded: the shop collects the rest at handover.
    {
      code: "deposit",
      label: "Advance",
      detail: "Part of the rent. Paid to the shop to hold the vehicle. Not refundable",
      paise: advancePaise,
    },
  ];
  return {
    lines,
    rentPaise: rent.rentPaise,
    deliveryFeePaise,
    bookingFeePaise: fee,
    partnerPayablePaise,
    depositPaise: advancePaise,
    payNowPaise: fee,
    payAtPickupPaise: partnerPayablePaise,
    rentWeeks: rent.weeks,
    rentDays: rent.days,
    rentHours: rent.hours,
    deliveryDistanceMetres: input.distanceMetres,
  };
}

function billableHours(pickupAt: Date, returnAt: Date): number {
  const span = returnAt.getTime() - pickupAt.getTime();
  if (span <= 0) throw new Error("Return must be after pickup");
  return Math.ceil(span / HOUR_MS);
}

/** Rent by whole days and half days (12 hours). A started half day counts in full. */
function halfDayRent(
  hours: number,
  dayPaise: number,
  halfDayPaise: number,
): { weeks: number; days: number; hours: number; rentPaise: number } {
  const halves = Math.ceil(hours / HOURS_PER_HALF_DAY);
  const days = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  // A half day never costs more than a whole one.
  const rentPaise = days * dayPaise + (half ? Math.min(halfDayPaise, dayPaise) : 0);
  return { weeks: 0, days, hours: half ? HOURS_PER_HALF_DAY : 0, rentPaise };
}

export function halfDayPrice(rates: {
  pricePerDayPaise: number;
  pricePerHalfDayPaise?: number;
}): number {
  return rates.pricePerHalfDayPaise ?? Math.round(rates.pricePerDayPaise / 2);
}

function rentDetail(rent: { weeks: number; days: number; hours: number }): string {
  const days = rent.weeks * 7 + rent.days;
  if (rent.hours === 0) return `${days} ${days === 1 ? "day" : "days"}`;
  return days === 0 ? "Half day" : `${days}½ days`;
}

function kmText(metres: number): string {
  return String(Math.round(metres / 100) / 10);
}

function radians(degrees: number): number {
  if (!Number.isFinite(degrees)) throw new Error("Coordinates must be finite numbers");
  return (degrees * Math.PI) / 180;
}

function assertPaise(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer number of paise`);
  }
}
