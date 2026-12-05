/** A shop's hours for one weekday. day: 0 is Sunday. Times are India wall clock, "HH:mm". */
export type WeekHour = {
  day: number;
  closed: boolean;
  opens?: string | null;
  closes?: string | null;
};

function minutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

/** Weekday of an India wall date, "YYYY-MM-DD". */
export function wallWeekday(day: string): number {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The hours that apply on an India wall date, or null when the shop is closed then. */
export function hoursOn(day: string, hours: readonly WeekHour[]): { opens: string; closes: string } | null {
  if (hours.length === 0) return { opens: "00:00", closes: "23:59" };
  const row = hours.find((hour) => hour.day === wallWeekday(day));
  if (!row || row.closed || !row.opens || !row.closes) return null;
  return { opens: row.opens, closes: row.closes };
}

/**
 * The shop is open at an India wall time, "YYYY-MM-DDTHH:mm". Opening and closing
 * minutes both count. The API checks the same rule when a booking is made.
 */
export function openAtWall(wall: string, hours: readonly WeekHour[]): boolean {
  const open = hoursOn(wall.slice(0, 10), hours);
  if (!open) return false;
  const at = minutes(wall.slice(11, 16));
  return at >= minutes(open.opens) && at <= minutes(open.closes);
}
