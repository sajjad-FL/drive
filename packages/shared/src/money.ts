import { z } from "zod";

/** Integer paise. One rupee is 100 paise. Never store money as a float. */
export const paiseSchema = z.number().int().nonnegative();

export type Paise = z.infer<typeof paiseSchema>;

/** All stored instants are UTC. Screens show this zone. */
export const DISPLAY_TIME_ZONE = "Asia/Kolkata" as const;
