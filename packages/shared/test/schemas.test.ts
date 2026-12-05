import { describe, expect, it } from "vitest";
import {
  BOOKING_STATUSES,
  BOOKABLE_VEHICLE_TYPES,
  CARS_ENABLED,
  DISPLAY_TIME_ZONE,
  LAUNCH_VEHICLE_TYPES,
  ROLES,
  bookingStatusSchema,
  formatPaise,
  kolkataIso,
  rupeeInput,
  rupeesToPaise,
  normalizePhone,
  otpRequestSchema,
  paiseSchema,
  pickupBalancePaise,
  refreshSessionSchema,
  roleSchema,
  vehicleTypeSchema,
} from "../src/index.js";

describe("booking statuses", () => {
  it("locks the brief's status names", () => {
    expect([...BOOKING_STATUSES]).toEqual([
      "PAYMENT_PENDING",
      "REQUESTED",
      "CONFIRMED",
      "ON_TRIP",
      "RETURNED",
      "COMPLETED",
      "EXPIRED",
      "REJECTED",
      "CANCELLED",
      "NO_SHOW",
      "INCIDENT",
      "DISPUTED",
    ]);
  });

  it("accepts every status and rejects anything else", () => {
    for (const status of BOOKING_STATUSES) {
      expect(bookingStatusSchema.parse(status)).toBe(status);
    }
    expect(bookingStatusSchema.safeParse("PENDING").success).toBe(false);
  });
});

describe("roles", () => {
  it("locks customer, partner, and admin", () => {
    expect([...ROLES]).toEqual(["customer", "partner", "admin"]);
    for (const role of ROLES) {
      expect(roleSchema.parse(role)).toBe(role);
    }
    expect(roleSchema.safeParse("owner").success).toBe(false);
  });
});

describe("vehicles and money", () => {
  it("offers cars alongside scooters and bikes", () => {
    expect(vehicleTypeSchema.parse("car")).toBe("car");
    expect(CARS_ENABLED).toBe(true);
    expect([...LAUNCH_VEHICLE_TYPES]).toEqual(["scooter", "bike"]);
    expect([...BOOKABLE_VEHICLE_TYPES]).toEqual(["scooter", "bike", "car"]);
  });

  it("stores money as whole paise and names the display zone", () => {
    expect(paiseSchema.parse(1500)).toBe(1500);
    expect(paiseSchema.parse(0)).toBe(0);
    expect(paiseSchema.safeParse(10.5).success).toBe(false);
    expect(paiseSchema.safeParse(-1).success).toBe(false);
    expect(DISPLAY_TIME_ZONE).toBe("Asia/Kolkata");
  });

  it("deducts the paid advance from the pickup balance", () => {
    expect(pickupBalancePaise(720_000, 10_000)).toBe(710_000);
    expect(pickupBalancePaise(10_000, 20_000)).toBe(0);
  });
});

describe("auth contract", () => {
  it("accepts an Indian mobile and a full international number", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("+14155552671")).toBe("+14155552671");
    expect(normalizePhone("123")).toBeNull();
  });

  it("requires a refresh token for the mobile client", () => {
    expect(refreshSessionSchema.safeParse({ client: "mobile" }).success).toBe(false);
    expect(
      refreshSessionSchema.safeParse({ client: "mobile", refreshToken: "x".repeat(20) })
        .success,
    ).toBe(true);
    expect(refreshSessionSchema.safeParse({ client: "web" }).success).toBe(true);
    expect(otpRequestSchema.safeParse({ phone: "+919876543210" }).success).toBe(true);
    expect(kolkataIso("2026-12-06T09:00")).toBe("2026-12-06T03:30:00.000Z");
    expect(kolkataIso("2026-12-06 09:00")).toBeNull();
    expect(formatPaise(50000)).toBe("₹500");
    expect(formatPaise(1050)).toBe("₹10.50");
    expect(rupeesToPaise("500")).toBe(50000);
    expect(rupeesToPaise("10.5")).toBe(1050);
    expect(rupeesToPaise("10.555")).toBeNull();
    expect(rupeeInput(1050)).toBe("10.50");
  });
});
