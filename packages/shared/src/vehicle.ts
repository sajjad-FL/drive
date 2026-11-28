import { z } from "zod";

export const VEHICLE_TYPES = ["scooter", "bike", "car"] as const;

export const vehicleTypeSchema = z.enum(VEHICLE_TYPES);

export type VehicleType = z.infer<typeof vehicleTypeSchema>;

/**
 * Launch catalogue. Cars stay in the data model and stay off while this is false.
 * This is a feature flag, not a price or timing rule.
 */
export const CARS_ENABLED = false;

export const LAUNCH_VEHICLE_TYPES = [
  "scooter",
  "bike",
] as const satisfies readonly VehicleType[];
