const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** `datetime-local` value as Asia/Kolkata wall time, not the laptop's zone. */
export function kolkataIso(wall: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }
  return new Date(
    Date.UTC(year, month - 1, day, hour, minute) - IST_OFFSET_MS,
  ).toISOString();
}

export function kolkataWall(iso: string): string {
  const wall = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}T${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`;
}

/** India wall time right now, "YYYY-MM-DDTHH:mm". Reads the clock. */
export function kolkataNow(): string {
  return kolkataWall(new Date().toISOString());
}

/** Whole rupees, or rupees and at most two digits. Integer paise. */
export function rupeesToPaise(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const frac = Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) return null;
  return whole * 100 + frac;
}

export function formatPaise(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const frac = Math.abs(paise % 100);
  const grouped = new Intl.NumberFormat("en-IN").format(whole);
  if (frac === 0) return `₹${grouped}`;
  return `₹${grouped}.${String(frac).padStart(2, "0")}`;
}

/** Rupee text for an input, from integer paise. */
export function rupeeInput(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const frac = Math.abs(paise % 100);
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, "0")}`;
}

export function kolkataLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

if (process.argv[1]?.endsWith("when.ts")) {
  const checks: [string, unknown, unknown][] = [
    ["iso", kolkataIso("2026-11-28T09:00"), "2026-11-28T03:30:00.000Z"],
    ["wall", kolkataWall("2026-11-28T03:30:00.000Z"), "2026-11-28T09:00"],
    ["bad", kolkataIso("2026-11-28T09"), null],
    ["rupees", rupeesToPaise("500"), 50000],
    ["frac", rupeesToPaise("10.5"), 1050],
    ["empty", rupeesToPaise(""), null],
    ["money", formatPaise(50000), "₹500"],
    ["money-frac", formatPaise(1050), "₹10.50"],
    ["rupee-input", rupeeInput(1050), "10.50"],
  ];
  for (const [name, actual, expected] of checks) {
    if (actual !== expected) throw new Error(`${name}: ${String(actual)}`);
  }
}
