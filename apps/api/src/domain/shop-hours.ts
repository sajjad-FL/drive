import { HttpError } from "../http/errors.js";
import type { ShopHour } from "./booking-store.js";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Weekday and minute of the day, in Asia/Kolkata wall time. */
function kolkataClock(instant: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return { day: DAYS.indexOf(weekday), minutes: (hour === 24 ? 0 : hour) * 60 + minute };
}

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

/**
 * The shop is open at this moment, by the hours the dealer set. Opening and closing
 * minutes both count, so a 9:00 to 18:00 shop takes a 18:00 return.
 * A shop with no hours set takes any time.
 */
export function shopOpenAt(instant: Date, hours: readonly ShopHour[]): boolean {
  if (hours.length === 0) return true;
  const clock = kolkataClock(instant);
  const row = hours.find((hour) => hour.day === clock.day);
  if (!row || row.closed || !row.opens || !row.closes) return false;
  return clock.minutes >= clockMinutes(row.opens) && clock.minutes <= clockMinutes(row.closes);
}

/** Pickup and return must both fall when the shop is open, so someone is there. */
export function assertShopOpen(
  times: { pickupAt?: Date; returnAt?: Date },
  hours: readonly ShopHour[],
): void {
  if (times.pickupAt && !shopOpenAt(times.pickupAt, hours)) {
    throw new HttpError(400, "The shop is closed at that pick-up time. Pick a time when it is open.");
  }
  if (times.returnAt && !shopOpenAt(times.returnAt, hours)) {
    throw new HttpError(400, "The shop is closed at that return time. Pick a time when it is open.");
  }
}
