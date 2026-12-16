import { describe, expect, it } from "vitest";
import {
  calculateBookingEnd,
  calculateBookingTotal,
  calculateCommission,
  datesOverlap,
  normalizeSudanPhone,
} from "../../js/utils.js";

describe("booking financial and date helpers", () => {
  it("uses a half-open interval for overlapping periods", () => {
    expect(datesOverlap("2026-01-01", "2026-01-05", "2026-01-04", "2026-01-07")).toBe(true);
    expect(datesOverlap("2026-01-01", "2026-01-05", "2026-01-05", "2026-01-08")).toBe(false);
  });

  it("calculates daily and weekly end dates", () => {
    expect(calculateBookingEnd("2026-01-01", "daily", 5)).toBe("2026-01-06");
    expect(calculateBookingEnd("2026-01-01", "weekly", 2)).toBe("2026-01-15");
  });

  it("calculates calendar monthly end dates", () => {
    expect(calculateBookingEnd("2026-01-31", "monthly", 1)).toBe("2026-02-28");
  });

  it("rejects invalid counts and prices", () => {
    expect(calculateBookingEnd("2026-01-01", "daily", 0)).toBeNull();
    expect(calculateBookingTotal(-1, 2)).toBeNull();
    expect(calculateBookingTotal(25000, 1.5)).toBeNull();
  });

  it("calculates the official 5 percent commission exactly", () => {
    expect(calculateCommission(100000)).toBe(5000);
    expect(calculateCommission(500000)).toBe(25000);
    expect(calculateCommission(1000000)).toBe(50000);
    expect(calculateCommission(2000000)).toBe(100000);
  });

  it("normalizes valid Sudan phone numbers", () => {
    expect(normalizeSudanPhone("0912345678")).toBe("+249912345678");
    expect(normalizeSudanPhone("+249912345678")).toBe("+249912345678");
    expect(normalizeSudanPhone("invalid")).toBe("");
  });
});
