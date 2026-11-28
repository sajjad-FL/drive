import { DISPLAY_TIME_ZONE } from "@drivekhom/shared";

export const VEHICLE_PAPERS = ["rc", "permit", "insurance", "fitness", "puc"] as const;

export type ExpiryPaper = {
  id: string;
  ownerUserId: string;
  type: string;
  expiresAt: Date;
  reviewStatus: "pending" | "approved" | "rejected";
  warningsSent: number[];
  vehicleId?: string;
  partnerId?: string;
};

export type ExpiryVehicle = {
  id: string;
  partnerId: string;
  listed: boolean;
};

export type ExpiryWarning = {
  documentId: string;
  userId: string;
  warnDay: number;
  title: string;
  body: string;
};

export type ExpiryPlan = {
  warnings: ExpiryWarning[];
  hideVehicleIds: string[];
};

export function expiryPlan(input: {
  now: Date;
  warnDays: readonly number[];
  papers: readonly ExpiryPaper[];
  vehicles: readonly ExpiryVehicle[];
}): ExpiryPlan {
  const today = calendarDay(input.now);
  const warnings: ExpiryWarning[] = [];
  for (const paper of input.papers) {
    if (paper.reviewStatus !== "approved") continue;
    const remaining = daysBetween(today, calendarDay(paper.expiresAt));
    if (!input.warnDays.includes(remaining) || paper.warningsSent.includes(remaining))
      continue;
    warnings.push({
      documentId: paper.id,
      userId: paper.ownerUserId,
      warnDay: remaining,
      title: "Document expiring",
      body: `Your ${paper.type.replaceAll("_", " ")} expires in ${remaining} days.`,
    });
  }

  const hideVehicleIds = input.vehicles
    .filter((vehicle) => vehicle.listed && shouldHide(vehicle, input.papers, input.now))
    .map((vehicle) => vehicle.id);

  return { warnings, hideVehicleIds };
}

export function shouldRelist(input: {
  vehicleId: string;
  partnerId: string;
  papers: readonly ExpiryPaper[];
  now: Date;
}): boolean {
  const vehiclePapers = input.papers.filter(
    (paper) => paper.vehicleId === input.vehicleId && paper.reviewStatus === "approved",
  );
  const licences = input.papers.filter(
    (paper) =>
      paper.partnerId === input.partnerId &&
      paper.type === "rental_licence" &&
      paper.reviewStatus === "approved",
  );
  const papersReady = VEHICLE_PAPERS.every((type) =>
    vehiclePapers.some((paper) => paper.type === type && paper.expiresAt > input.now),
  );
  const licenceReady = licences.some((paper) => paper.expiresAt > input.now);
  return papersReady && licenceReady;
}

function shouldHide(
  vehicle: ExpiryVehicle,
  papers: readonly ExpiryPaper[],
  now: Date,
): boolean {
  const vehiclePapers = papers.filter((paper) => paper.vehicleId === vehicle.id);
  const expiredPaper = VEHICLE_PAPERS.some((type) =>
    expiredWithoutReplacement(vehiclePapers, type, now),
  );
  const licences = papers.filter(
    (paper) => paper.partnerId === vehicle.partnerId && paper.type === "rental_licence",
  );
  return expiredPaper || expiredWithoutReplacement(licences, "rental_licence", now);
}

function expiredWithoutReplacement(
  papers: readonly ExpiryPaper[],
  type: string,
  now: Date,
): boolean {
  const approved = papers.filter(
    (paper) => paper.type === type && paper.reviewStatus === "approved",
  );
  if (approved.length === 0) return false;
  return approved.every((paper) => paper.expiresAt <= now);
}

export function calendarDay(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function daysBetween(startDay: string, endDay: string): number {
  const start = Date.parse(`${startDay}T00:00:00Z`);
  const end = Date.parse(`${endDay}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}
