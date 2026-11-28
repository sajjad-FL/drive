import { describe, expect, it } from "vitest";
import {
  adminReports,
  isTodayPickup,
  kolkataDay,
  onKolkataDay,
} from "../src/domain/admin-reports.js";

describe("admin reports", () => {
  it("sums captured fees and leaves unpaid bookings out of revenue", () => {
    const pickup = new Date("2026-12-06T03:30:00.000Z");
    const report = adminReports([
      row("COMPLETED", "vehicle-1", 1500, pickup),
      row("CONFIRMED", "vehicle-1", 500, pickup),
      row("CANCELLED", "vehicle-2", 900, pickup),
      row("PAYMENT_PENDING", "vehicle-2", 999, pickup),
    ]);
    expect(report.revenuePaise).toBe(2000);
    expect(report.cancellations).toBe(1);
    expect(report.topVehicles[0]).toEqual({
      vehicleId: "vehicle-1",
      trips: 2,
      feePaise: 2000,
    });
    expect(report.bookings).toEqual(
      expect.arrayContaining([
        { status: "COMPLETED", count: 1 },
        { status: "CANCELLED", count: 1 },
      ]),
    );
  });

  it("uses the Asia/Kolkata day for today's pickups", () => {
    const now = new Date("2026-12-06T03:30:00.000Z");
    const day = kolkataDay(now);
    expect(onKolkataDay(now, day)).toBe(true);
    expect(onKolkataDay(new Date("2026-12-08T03:30:00.000Z"), day)).toBe(false);
    expect(isTodayPickup("REQUESTED")).toBe(true);
    expect(isTodayPickup("PAYMENT_PENDING")).toBe(false);
  });
});

function row(status: string, vehicleId: string, bookingFeePaise: number, pickupAt: Date) {
  return {
    id: vehicleId + status,
    status,
    vehicleId,
    bookingFeePaise,
    pickupAt,
    returnAt: pickupAt,
  };
}
