const DONE = new Set(["COMPLETED", "RETURNED"]);
const OPEN = new Set(["REQUESTED", "CONFIRMED", "ON_TRIP", "INCIDENT", "DISPUTED"]);

export type EarningRow = {
  status: string;
  bookingFeePaise: number;
  partnerPayablePaise: number;
};

export type EarningBucket = {
  trips: number;
  commissionPaise: number;
  partnerPaise: number;
};

/** Sums locked snapshots. Unpaid and rejected rows are left out. */
export function earningsReport(rows: readonly EarningRow[]): {
  completed: EarningBucket;
  open: EarningBucket;
  noShow: EarningBucket;
} {
  return {
    completed: bucket(rows, DONE, true),
    open: bucket(rows, OPEN, true),
    noShow: bucket(rows, new Set(["NO_SHOW"]), false),
  };
}

/** `soon` uses the longest warning day from settings. */
export function documentWarning(
  expiresAt: Date,
  now: Date,
  warnDays: readonly number[],
): "ok" | "soon" | "expired" {
  if (expiresAt.getTime() <= now.getTime()) return "expired";
  const windowDays = warnDays.length === 0 ? 0 : Math.max(...warnDays);
  const horizon = now.getTime() + windowDays * 24 * 60 * 60 * 1000;
  return expiresAt.getTime() <= horizon ? "soon" : "ok";
}

function bucket(
  rows: readonly EarningRow[],
  statuses: Set<string>,
  includePartner: boolean,
): EarningBucket {
  const matched = rows.filter((row) => statuses.has(row.status));
  return {
    trips: matched.length,
    commissionPaise: matched.reduce((sum, row) => sum + row.bookingFeePaise, 0),
    partnerPaise: includePartner
      ? matched.reduce((sum, row) => sum + row.partnerPayablePaise, 0)
      : 0,
  };
}
