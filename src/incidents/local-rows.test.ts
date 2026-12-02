import type { QueuedAction } from "@/offline/types";
import { DRIVER_ID, queuedStatus } from "@/test/queue-fixtures";

import { rejectedDraft } from "@/test/incident-draft-fixtures";

import { notSentRowsOf, pendingRowsOf } from "./local-rows";

function queuedIncident(
  overrides: Partial<Extract<QueuedAction, { kind: "incident" }>>,
): Extract<QueuedAction, { kind: "incident" }> {
  return {
    id: "i",
    driverId: DRIVER_ID,
    createdAt: "2026-11-27T01:00:00.000Z",
    attempts: 0,
    kind: "incident",
    orderId: null,
    body: { title: "t", reason: "OTHER", description: "d" },
    files: [],
    ...overrides,
  };
}

describe("pendingRowsOf", () => {
  it("keeps only the incidents of the driver, newest first", () => {
    const older = queuedIncident({ id: "old" });
    const newer = queuedIncident({
      id: "new",
      createdAt: "2026-11-27T02:00:00.000Z",
    });
    const foreign = queuedIncident({ id: "x", driverId: "other" });

    const rows = pendingRowsOf(
      [older, queuedStatus(), foreign, newer],
      DRIVER_ID,
    );

    expect(rows).toEqual([
      { kind: "pending", action: newer },
      { kind: "pending", action: older },
    ]);
  });

  it("returns nothing without a signed-in driver", () => {
    expect(pendingRowsOf([queuedIncident({})], undefined)).toEqual([]);
  });
});

describe("notSentRowsOf", () => {
  const NOW = Date.parse("2026-12-01T00:00:00.000Z");

  it("puts the draft that expires first on top and flags the last day", () => {
    const rows = notSentRowsOf(
      {
        late: rejectedDraft("late", 12),
        soon: rejectedDraft("soon", 1),
        other: rejectedDraft("other", 0, { driverId: "another-driver" }),
      },
      rejectedDraft("x", 1).driverId,
      NOW,
    );

    expect(rows.map((row) => row.kind === "not-sent" && row.draft.id)).toEqual([
      "soon",
      "late",
    ]);
    expect(rows).toMatchObject([
      { deletionText: "Deleted in 1 day", isUrgent: true },
      { deletionText: "Deleted in 12 days", isUrgent: false },
    ]);
  });
});
