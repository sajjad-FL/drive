import { DISPLAY_TIME_ZONE } from "@drivekhom/shared";
import type { Listing } from "./listing";
import type { TripBooking } from "./trip-view";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const dayMonth = new Intl.DateTimeFormat("en-IN", {
  timeZone: DISPLAY_TIME_ZONE,
  day: "numeric",
  month: "short",
});
const weekdayDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: DISPLAY_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
});
const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: DISPLAY_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

/** "12 Dec" */
export function shortDay(iso: string): string {
  return dayMonth.format(new Date(iso));
}

/** "Sat, 12 Dec" */
export function longDay(iso: string): string {
  return weekdayDay.format(new Date(iso));
}

/** "9:00 am" */
export function timeOfDay(iso: string): string {
  return clock.format(new Date(iso));
}

/** "8 days" or "6 h", from pickup to return. */
export function tripLength(booking: Pick<TripBooking, "pickupAt" | "returnAt">): string {
  const ms = Date.parse(booking.returnAt) - Date.parse(booking.pickupAt);
  if (ms < DAY) {
    const hours = Math.max(1, Math.round(ms / HOUR));
    return `${hours} h`;
  }
  const days = Math.round(ms / DAY);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** "in 7 days", "tomorrow", "in 5 h", "today", from the pickup time. Reads the clock. */
export function startsIn(iso: string): string {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "pickup due";
  if (ms < HOUR) return "within the hour";
  if (ms < 12 * HOUR) return `in ${Math.round(ms / HOUR)} h`;
  const days = Math.round(ms / DAY);
  if (days <= 1) return "tomorrow";
  return `in ${days} days`;
}

/** "30h 12m" left until the return, or how late it is. Reads the clock. */
export function returnClock(iso: string): { text: string; late: boolean } {
  const ms = Date.parse(iso) - Date.now();
  const late = ms < 0;
  const left = Math.abs(ms);
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / 60_000);
  const text =
    hours >= 48
      ? `${Math.floor(hours / 24)}d ${hours % 24}h`
      : hours > 0
        ? `${hours}h ${minutes}m`
        : `${minutes}m`;
  return { text, late };
}

/** Share of the trip that has passed, 0 to 1. Reads the clock. */
export function tripProgress(booking: Pick<TripBooking, "pickupAt" | "returnAt">): number {
  const start = Date.parse(booking.pickupAt);
  const end = Date.parse(booking.returnAt);
  if (end <= start) return 1;
  return Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
}

/** Google Maps directions to the pickup point. */
export function directionsUrl(point: Listing["pickupPoint"]): string {
  const destination =
    point.latitude !== undefined && point.longitude !== undefined
      ? `${point.latitude},${point.longitude}`
      : `${point.name}, ${point.address}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/** A calendar file for the trip, as a data link the phone opens in its calendar. */
export function calendarLink(
  booking: Pick<TripBooking, "id" | "pickupAt" | "returnAt">,
  title: string,
  place: string,
): string {
  const stamp = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const text = (value: string) => value.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dwijo//Trips//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@dwijo`,
    `DTSTAMP:${stamp(booking.pickupAt)}`,
    `DTSTART:${stamp(booking.pickupAt)}`,
    `DTEND:${stamp(booking.returnAt)}`,
    `SUMMARY:${text(title)}`,
    `LOCATION:${text(place)}`,
    "DESCRIPTION:Bring your original driving licence. Show the pickup code at the shop.",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}
