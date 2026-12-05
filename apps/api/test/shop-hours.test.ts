import { describe, expect, it } from "vitest";
import { assertShopOpen, shopOpenAt } from "../src/domain/shop-hours.js";
import { guwahatiOpeningHours } from "../src/seed/guwahati.js";

// Monday to Saturday 9:00 to 20:00, closed on Sunday. Times below are India time.
const hours = guwahatiOpeningHours();
const ist = (wall: string) => new Date(`${wall}:00+05:30`);

describe("shop hours", () => {
  it("takes times from opening to closing, both included", () => {
    expect(shopOpenAt(ist("2026-12-07T09:00"), hours)).toBe(true);
    expect(shopOpenAt(ist("2026-12-07T20:00"), hours)).toBe(true);
    expect(shopOpenAt(ist("2026-12-07T08:59"), hours)).toBe(false);
    expect(shopOpenAt(ist("2026-12-07T20:01"), hours)).toBe(false);
  });

  it("refuses a closed day", () => {
    expect(shopOpenAt(ist("2026-12-06T12:00"), hours)).toBe(false);
  });

  it("takes any time when the shop set no hours", () => {
    expect(shopOpenAt(ist("2026-12-06T03:00"), [])).toBe(true);
  });

  it("names the end that falls outside the hours", () => {
    expect(() =>
      assertShopOpen({ pickupAt: ist("2026-12-07T07:00"), returnAt: ist("2026-12-07T12:00") }, hours),
    ).toThrow(/pick-up/);
    expect(() =>
      assertShopOpen({ pickupAt: ist("2026-12-07T10:00"), returnAt: ist("2026-12-07T22:00") }, hours),
    ).toThrow(/return/);
    expect(() =>
      assertShopOpen({ pickupAt: ist("2026-12-07T10:00"), returnAt: ist("2026-12-08T10:00") }, hours),
    ).not.toThrow();
  });
});
