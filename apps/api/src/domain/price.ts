import { bookingFeePaise } from "./money.js";

const HOUR_MS = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;
const HOURS_PER_WEEK = 24 * 7;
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
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  depositPaise: number;
  distanceMetres: number;
  bookingFeeBps: number;
  deliveryFeePerKmPaise: number;
}): PriceQuote {
  assertPaise(input.pricePerHourPaise, "Hourly rate");
  assertPaise(input.pricePerDayPaise, "Daily rate");
  assertPaise(input.pricePerWeekPaise, "Weekly rate");
  assertPaise(input.depositPaise, "Deposit");
  assertPaise(input.deliveryFeePerKmPaise, "Delivery rate");
  if (!Number.isInteger(input.distanceMetres) || input.distanceMetres < 0) {
    throw new Error("Distance must be a whole number of metres");
  }
  const hours = billableHours(input.pickupAt, input.returnAt);
  const rent = cheapestRent(hours, {
    hour: input.pricePerHourPaise,
    day: input.pricePerDayPaise,
    week: input.pricePerWeekPaise,
  });
  const deliveryFeePaise = Math.round(
    (input.distanceMetres * input.deliveryFeePerKmPaise) / 1000,
  );
  const fee = bookingFeePaise(rent.rentPaise, input.bookingFeeBps);
  const partnerPayablePaise = rent.rentPaise - fee + deliveryFeePaise;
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
    { code: "booking_fee", label: "Booking fee", detail: "Pay now", paise: fee },
    {
      code: "partner_payable",
      label: "Pay the partner at pickup",
      detail: "Rest of the rent and the delivery",
      paise: partnerPayablePaise,
    },
    {
      code: "deposit",
      label: "Refundable deposit",
      detail: "Pay the partner at pickup",
      paise: input.depositPaise,
    },
  ];
  return {
    lines,
    rentPaise: rent.rentPaise,
    deliveryFeePaise,
    bookingFeePaise: fee,
    partnerPayablePaise,
    depositPaise: input.depositPaise,
    payNowPaise: fee,
    payAtPickupPaise: partnerPayablePaise + input.depositPaise,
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

function cheapestRent(
  hours: number,
  rates: { hour: number; day: number; week: number },
): { weeks: number; days: number; hours: number; rentPaise: number } {
  const maxWeeks = Math.ceil(hours / HOURS_PER_WEEK);
  let best: { weeks: number; days: number; hours: number; rentPaise: number } | null =
    null;
  for (let weeks = 0; weeks <= maxWeeks; weeks += 1) {
    const afterWeeks = hours - weeks * HOURS_PER_WEEK;
    const maxDays = Math.max(0, Math.ceil(afterWeeks / HOURS_PER_DAY));
    for (let days = 0; days <= maxDays; days += 1) {
      const extraHours = Math.max(0, afterWeeks - days * HOURS_PER_DAY);
      const rentPaise = weeks * rates.week + days * rates.day + extraHours * rates.hour;
      if (!best || rentPaise < best.rentPaise) {
        best = { weeks, days, hours: extraHours, rentPaise };
      }
    }
  }
  if (!best) throw new Error("Rent could not be priced");
  return best;
}

function rentDetail(rent: { weeks: number; days: number; hours: number }): string {
  const parts = [
    rent.weeks > 0 ? `${rent.weeks} ${rent.weeks === 1 ? "week" : "weeks"}` : "",
    rent.days > 0 ? `${rent.days} ${rent.days === 1 ? "day" : "days"}` : "",
    rent.hours > 0 ? `${rent.hours} ${rent.hours === 1 ? "hour" : "hours"}` : "",
  ].filter((part) => part !== "");
  return parts.join(", ");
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
