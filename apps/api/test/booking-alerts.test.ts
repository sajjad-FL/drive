import { describe, expect, it } from "vitest";
import {
  alertRoles,
  bookingScreen,
  eventNotice,
  shouldAnnounce,
  templateScreen,
  watchBookings,
} from "../src/domain/booking-alerts.js";
import type { StatusEvent } from "../src/domain/booking-status.js";
import type {
  BookingOps,
  BookingStore,
  StoredBooking,
} from "../src/domain/booking-store.js";

const at = new Date("2026-12-01T00:00:00.000Z");

function event(partial: Pick<StatusEvent, "from" | "to" | "reason">): StatusEvent {
  return { ...partial, actorId: "user-1", at };
}

function booking(history: StatusEvent[]): StoredBooking {
  return { id: "booking-1", statusHistory: history } as StoredBooking;
}

function store() {
  const rows = new Map<string, StoredBooking>();
  const ops = {
    async booking(id: string) {
      return rows.get(id) ?? null;
    },
    async saveBooking(row: StoredBooking) {
      rows.set(row.id, row);
    },
    async insertBooking(row: StoredBooking) {
      rows.set(row.id, row);
      return row;
    },
  };
  const bare = {
    async transaction<T>(run: (inner: BookingOps) => Promise<T>) {
      return run(ops as unknown as BookingOps);
    },
  } as BookingStore;
  return { bare, rows };
}

describe("booking alerts", () => {
  it("opens the screen for that role and status", () => {
    expect(bookingScreen("customer", "ON_TRIP", "abc")).toBe("/bookings/abc");
    expect(bookingScreen("partner", "CONFIRMED", "abc")).toBe("/partner/handover/abc");
    expect(bookingScreen("partner", "ON_TRIP", "abc")).toBe("/partner/return/abc");
    expect(bookingScreen("partner", "REQUESTED", "abc")).toBe("/");
    expect(bookingScreen("admin", "DISPUTED", "abc")).toBe("/");
    expect(templateScreen("partner", "pickup_partner", "abc")).toBe(
      "/partner/handover/abc",
    );
    expect(templateScreen("partner", "late_return", "abc")).toBe("/partner/return/abc");
    expect(templateScreen("customer", "no_show", "abc")).toBe("/bookings/abc");
    expect(templateScreen("partner", "request_expired", "abc")).toBe("/");
    expect(eventNotice("CONFIRMED", "Partner accepted")).toEqual({
      title: "Booking confirmed",
      body: "Partner accepted",
    });
    expect(shouldAnnounce("Partner accepted")).toBe(true);
    expect(shouldAnnounce("Partner did not answer")).toBe(false);
    expect(shouldAnnounce("No handover")).toBe(false);
    expect(shouldAnnounce("SOS")).toBe(false);
    expect(alertRoles(event({ from: null, to: "PAYMENT_PENDING", reason: "x" }))).toEqual(
      ["customer"],
    );
    expect(
      alertRoles(event({ from: "PAYMENT_PENDING", to: "REQUESTED", reason: "x" })),
    ).toEqual(["customer", "partner"]);
  });

  it("notifies a new status after commit, and not when the save rolls back", async () => {
    const first = store();
    const noted: string[] = [];
    const watched = watchBookings(first.bare, async (_booking, row) => {
      noted.push(row.reason);
    });
    const started = booking([
      event({ from: null, to: "PAYMENT_PENDING", reason: "Customer started payment" }),
    ]);
    await watched.transaction(async (ops) => {
      await ops.insertBooking(started);
    });
    expect(noted).toEqual(["Customer started payment"]);

    const requested = booking([
      ...started.statusHistory,
      event({ from: "PAYMENT_PENDING", to: "REQUESTED", reason: "Booking fee captured" }),
    ]);
    await watched.transaction(async (ops) => {
      await ops.saveBooking(requested);
    });
    expect(noted).toEqual(["Customer started payment", "Booking fee captured"]);

    await watched.transaction(async (ops) => {
      await ops.saveBooking(requested);
    });
    expect(noted).toEqual(["Customer started payment", "Booking fee captured"]);

    const second = store();
    const rolled: string[] = [];
    const failing = watchBookings(second.bare, async (_booking, row) => {
      rolled.push(row.reason);
    });
    await expect(
      failing.transaction(async (ops) => {
        await ops.saveBooking(started);
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");
    expect(rolled).toEqual([]);
  });
});
