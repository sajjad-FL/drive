import { z } from "zod";

export const VEHICLE_TYPES = ["scooter", "bike", "car"] as const;

export const vehicleTypeSchema = z.enum(VEHICLE_TYPES);

export type VehicleType = z.infer<typeof vehicleTypeSchema>;

/**
 * Cars can be listed and booked. Settings.carsEnabled is the live switch the
 * API checks; this sets its default and what the apps show.
 * This is a feature flag, not a price or timing rule.
 */
export const CARS_ENABLED: boolean = true;

/** Two-wheelers, the original launch catalogue. */
export const LAUNCH_VEHICLE_TYPES = [
  "scooter",
  "bike",
] as const satisfies readonly VehicleType[];

/** Types people can search, book, and list while CARS_ENABLED is set. */
export const BOOKABLE_VEHICLE_TYPES: readonly VehicleType[] = CARS_ENABLED
  ? VEHICLE_TYPES
  : LAUNCH_VEHICLE_TYPES;
