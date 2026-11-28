const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const UNPAID = new Set(["PAYMENT_PENDING", "EXPIRED", "REJECTED"]);
const PICKUP = new Set(["REQUESTED", "CONFIRMED", "ON_TRIP", "NO_SHOW"]);
const RETURNING = new Set(["ON_TRIP", "RETURNED", "INCIDENT", "DISPUTED"]);

export type ReportRow = {
  id: string;
  status: string;
  vehicleId: string;
  bookingFeePaise: number;
  pickupAt: Date;
  returnAt: Date;
};

export function kolkataDay(now: Date): { from: Date; to: Date } {
  const wall = new Date(now.getTime() + IST_OFFSET_MS);
  const from =
    Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) -
    IST_OFFSET_MS;
  return { from: new Date(from), to: new Date(from + DAY_MS) };
}

export function onKolkataDay(instant: Date, day: { from: Date; to: Date }): boolean {
  return instant.getTime() >= day.from.getTime() && instant.getTime() < day.to.getTime();
}

export function isTodayPickup(status: string): boolean {
  return PICKUP.has(status);
}

export function isTodayReturn(status: string): boolean {
  return RETURNING.has(status);
}

/** Cancelled fees stay out of revenue. ponytail: join the refund ledger if kept-vs-refunded fees need a line of their own. */
export function adminReports(rows: readonly ReportRow[]): {
  bookings: { status: string; count: number }[];
  revenuePaise: number;
  cancellations: number;
  topVehicles: { vehicleId: string; trips: number; feePaise: number }[];
} {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  const earned = rows.filter(
    (row) => !UNPAID.has(row.status) && row.status !== "CANCELLED",
  );
  const byVehicle = new Map<string, { trips: number; feePaise: number }>();
  for (const row of earned) {
    const current = byVehicle.get(row.vehicleId) ?? { trips: 0, feePaise: 0 };
    current.trips += 1;
    current.feePaise += row.bookingFeePaise;
    byVehicle.set(row.vehicleId, current);
  }
  return {
    bookings: [...counts.entries()].map(([status, count]) => ({ status, count })),
    revenuePaise: earned.reduce((sum, row) => sum + row.bookingFeePaise, 0),
    cancellations: counts.get("CANCELLED") ?? 0,
    topVehicles: [...byVehicle.entries()]
      .map(([vehicleId, totals]) => ({ vehicleId, ...totals }))
      .sort((a, b) => b.trips - a.trips || b.feePaise - a.feePaise)
      .slice(0, 5),
  };
}
