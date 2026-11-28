import { describe, expect, it } from "vitest";
import { documentWarning, earningsReport } from "../src/domain/earnings.js";
import { Settings, initialSettings } from "../src/models/system.js";

describe("partner earnings", () => {
  it("sums locked fees and leaves unpaid bookings out", () => {
    const report = earningsReport([
      { status: "COMPLETED", bookingFeePaise: 1500, partnerPayablePaise: 8500 },
      { status: "RETURNED", bookingFeePaise: 500, partnerPayablePaise: 2000 },
      { status: "CONFIRMED", bookingFeePaise: 700, partnerPayablePaise: 3000 },
      { status: "NO_SHOW", bookingFeePaise: 400, partnerPayablePaise: 9000 },
      { status: "PAYMENT_PENDING", bookingFeePaise: 999, partnerPayablePaise: 999 },
      { status: "CANCELLED", bookingFeePaise: 100, partnerPayablePaise: 100 },
    ]);
    expect(report.completed).toEqual({
      trips: 2,
      commissionPaise: 2000,
      partnerPaise: 10500,
    });
    expect(report.open).toEqual({ trips: 1, commissionPaise: 700, partnerPaise: 3000 });
    expect(report.noShow).toEqual({ trips: 1, commissionPaise: 400, partnerPaise: 0 });
  });

  it("warns from the settings window and marks an expired paper", () => {
    const settings = new Settings(initialSettings);
    const now = new Date("2026-12-01T00:00:00.000Z");
    const day = 24 * 60 * 60 * 1000;
    const windowDays = Math.max(...settings.documentWarnDays);
    expect(
      documentWarning(
        new Date(now.getTime() + (windowDays - 1) * day),
        now,
        settings.documentWarnDays,
      ),
    ).toBe("soon");
    expect(
      documentWarning(
        new Date(now.getTime() + (windowDays + 1) * day),
        now,
        settings.documentWarnDays,
      ),
    ).toBe("ok");
    expect(
      documentWarning(new Date(now.getTime() - day), now, settings.documentWarnDays),
    ).toBe("expired");
  });
});
