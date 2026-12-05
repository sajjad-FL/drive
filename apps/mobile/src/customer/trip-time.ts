import { DISPLAY_TIME_ZONE } from "@drivekhom/shared";
import { fill, t } from "@/i18n";

/* The same helpers as the website's lib/trip-time.ts, in the app's words. */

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

type Span = { pickupAt: string; returnAt: string };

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

/** "8 days" or "6 h". */
export function tripLength(span: Span): string {
  const ms = Date.parse(span.returnAt) - Date.parse(span.pickupAt);
  if (ms < DAY) return `${Math.max(1, Math.round(ms / HOUR))} h`;
  const days = Math.round(ms / DAY);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** "in 7 days", "tomorrow", "in 5 h", from the pickup time. */
export function startsIn(iso: string, now = Date.now()): string {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return t("pickupDue");
  if (ms < HOUR) return t("withinHour");
  if (ms < 12 * HOUR) return fill(t("inHours"), { count: String(Math.round(ms / HOUR)) });
  const days = Math.round(ms / DAY);
  if (days <= 1) return t("tomorrow");
  return fill(t("inDays"), { count: String(days) });
}

/** "30h 12m" left until the return, or how late it is. */
export function returnClock(iso: string, now = Date.now()): { text: string; late: boolean } {
  const ms = Date.parse(iso) - now;
  const left = Math.abs(ms);
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / 60_000);
  const text =
    hours >= 48
      ? `${Math.floor(hours / 24)}d ${hours % 24}h`
      : hours > 0
        ? `${hours}h ${minutes}m`
        : `${minutes}m`;
  return { text, late: ms < 0 };
}

/** Share of the trip that has passed, 0 to 1. */
export function tripProgress(span: Span, now = Date.now()): number {
  const start = Date.parse(span.pickupAt);
  const end = Date.parse(span.returnAt);
  if (end <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

/** Google Calendar's "add event" page; phones open it in the calendar app. */
export function calendarUrl(span: Span & { id: string }, title: string, place: string): string {
  const stamp = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${stamp(span.pickupAt)}/${stamp(span.returnAt)}`,
    location: place,
    details: "Bring your original driving licence. Show the pickup code at the shop.",
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}
