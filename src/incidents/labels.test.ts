import {
  incident,
  otherReasonIncident,
  redactedIncident,
} from "@/test/incident-fixtures";

import {
  INCIDENT_REASON_LABELS,
  INCIDENT_STATUS_LABELS,
  isRedacted,
  reasonTextOf,
  titleTextOf,
} from "./labels";

describe("INCIDENT_REASON_LABELS", () => {
  it("lists the eleven reasons in contract order with English names", () => {
    expect(Object.entries(INCIDENT_REASON_LABELS)).toEqual([
      ["VEHICLE_BREAKDOWN", "Vehicle breakdown"],
      ["TRAFFIC_ACCIDENT", "Traffic accident"],
      ["LOAD_DAMAGE", "Load damage"],
      ["LOAD_DISCREPANCY", "Load discrepancy"],
      ["SITE_ACCESS_DENIED", "Site access denied"],
      ["UNSAFE_SITE_CONDITIONS", "Unsafe site conditions"],
      ["EQUIPMENT_FAILURE", "Equipment failure"],
      ["THEFT_OR_VANDALISM", "Theft or vandalism"],
      ["INJURY_OR_MEDICAL", "Injury or medical"],
      ["WEATHER_OR_ROAD", "Weather or road"],
      ["OTHER", "Other"],
    ]);
  });
});

describe("INCIDENT_STATUS_LABELS", () => {
  it("names the three statuses", () => {
    expect(INCIDENT_STATUS_LABELS).toEqual({
      OPEN: "Open",
      IN_REVIEW: "In review",
      SOLVED: "Solved",
    });
  });
});

describe("reasonTextOf", () => {
  it("returns the free text when the reason is OTHER", () => {
    expect(reasonTextOf(otherReasonIncident)).toBe("Dock door jammed");
  });

  it("returns the label when the reason is not OTHER", () => {
    expect(reasonTextOf(incident({ id: "a", reason: "LOAD_DAMAGE" }))).toBe(
      "Load damage",
    );
  });

  it("returns the label when OTHER has no text", () => {
    expect(
      reasonTextOf(incident({ id: "a", reason: "OTHER", reasonOther: null })),
    ).toBe("Other");
  });

  it("ignores a stale free text on a non-OTHER reason", () => {
    expect(
      reasonTextOf(
        incident({ id: "a", reason: "LOAD_DAMAGE", reasonOther: "old" }),
      ),
    ).toBe("Load damage");
  });
});

describe("titleTextOf", () => {
  it("returns the title", () => {
    expect(titleTextOf(incident({ id: "a", title: "Flat tyre" }))).toBe(
      "Flat tyre",
    );
  });

  it("returns 'Details cleared' when the title is null", () => {
    expect(titleTextOf(redactedIncident)).toBe("Details cleared");
  });
});

describe("isRedacted", () => {
  it("depends only on redactedAt", () => {
    expect(isRedacted(redactedIncident)).toBe(true);
    expect(isRedacted(incident({ id: "a", title: null }))).toBe(false);
    expect(
      isRedacted(incident({ id: "a", redactedAt: "2026-11-28T00:00:00.000Z" })),
    ).toBe(true);
  });
});
