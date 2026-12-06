import { describe, it, expect } from "vitest";
import { localIsoDate } from "../dates";

describe("localIsoDate", () => {
  it("uses the local calendar date, not UTC", () => {
    // 11pm local on Dec 5 is already Dec 6 in UTC for anyone west of UTC
    expect(localIsoDate(new Date(2026, 11, 5, 23, 30))).toBe("2026-12-05");
    expect(localIsoDate(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
  });
});
