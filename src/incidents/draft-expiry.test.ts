import { daysUntilDeletion, deletionTextOf, isExpired } from "./draft-expiry";

const NOW = Date.parse("2026-12-01T00:00:00.000Z");
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function at(offsetMs: number): string {
  return new Date(NOW + offsetMs).toISOString();
}

describe("daysUntilDeletion", () => {
  it("rounds up: 11 days and 1 hour is 12", () => {
    expect(daysUntilDeletion(at(11 * DAY_MS + HOUR_MS), NOW)).toBe(12);
  });

  it("is 1 with less than a day left", () => {
    expect(daysUntilDeletion(at(HOUR_MS), NOW)).toBe(1);
    expect(daysUntilDeletion(at(DAY_MS), NOW)).toBe(1);
  });

  it("is 0 at the exact expiry and never goes below", () => {
    expect(daysUntilDeletion(at(0), NOW)).toBe(0);
    expect(daysUntilDeletion(at(-5 * DAY_MS), NOW)).toBe(0);
  });
});

describe("deletionTextOf", () => {
  it.each([
    [12, "Deleted in 12 days"],
    [1, "Deleted in 1 day"],
    [0, "Deleted today"],
  ])("says %p as %p", (days, text) => {
    expect(deletionTextOf(days)).toBe(text);
  });
});

describe("isExpired", () => {
  it("is false before expiresAt", () => {
    expect(isExpired({ expiresAt: at(1) }, NOW)).toBe(false);
  });

  it("is true from expiresAt inclusive", () => {
    expect(isExpired({ expiresAt: at(0) }, NOW)).toBe(true);
    expect(isExpired({ expiresAt: at(-1) }, NOW)).toBe(true);
  });
});
