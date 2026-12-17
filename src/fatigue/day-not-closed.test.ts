import { fatigueStatusFixture } from "@/test/fatigue-fixtures";

import { isDayNotClosed } from "./day-not-closed";

describe("isDayNotClosed", () => {
  const startedAt = "2026-11-26T01:35:00.000Z";
  const ONE_DAY_MS = 24 * 60 * 60_000;
  const after = (ms: number): Date => new Date(Date.parse(startedAt) + ms);
  const status = { ...fatigueStatusFixture, dayStartedAt: startedAt };

  it("is false at exactly 24 hours", () => {
    expect(isDayNotClosed(status, after(ONE_DAY_MS))).toBe(false);
  });

  it("is true one millisecond past 24 hours", () => {
    expect(isDayNotClosed(status, after(ONE_DAY_MS + 1))).toBe(true);
  });

  it("is false without a day start", () => {
    expect(
      isDayNotClosed({ ...status, dayStartedAt: null }, after(2 * ONE_DAY_MS)),
    ).toBe(false);
  });
});
