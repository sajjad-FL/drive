import { z } from "zod";

/** Integer paise. One rupee is 100 paise. Never store money as a float. */
export const paiseSchema = z.number().int().nonnegative();

export type Paise = z.infer<typeof paiseSchema>;

/** Rent still due to the partner after their already-paid advance is deducted. */
export function pickupBalancePaise(
  partnerPayablePaise: number,
  advancePaise: number,
): number {
  return Math.max(0, partnerPayablePaise - advancePaise);
}

/** All stored instants are UTC. Screens show this zone. */
export const DISPLAY_TIME_ZONE = "Asia/Kolkata" as const;
