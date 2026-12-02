import { useQueueStore } from "@/offline/queue-store";
import { DRIVER_ID } from "@/test/queue-fixtures";

import { enqueueIncident } from "./enqueue-incident";
import type { QueuedEvidence } from "./types";

const FILE: QueuedEvidence = {
  uri: `file:///documents/incidents/${DRIVER_ID}/report-1/1.jpg`,
  name: "photo.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 11,
  fileKey: "incidents/key-1",
};
const input = {
  orderId: "order-1",
  body: {
    title: "Gate locked at Braeside",
    reason: "SITE_ACCESS_DENIED" as const,
    description: "Nobody answering at the gate.",
  },
  files: [FILE],
};

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-11-27T01:02:03.000Z"));
  useQueueStore.setState({ actions: [], notices: [] });
});
afterEach(() => jest.useRealTimers());

describe("enqueueIncident", () => {
  it("queues an incident action with the report id, the driver and the tap time", () => {
    const action = enqueueIncident(input, {
      driverId: DRIVER_ID,
      id: "report-1",
    });

    expect(action).toEqual({
      ...input,
      kind: "incident",
      id: "report-1",
      driverId: DRIVER_ID,
      createdAt: "2026-11-27T01:02:03.000Z",
      attempts: 0,
    });
    expect(useQueueStore.getState().actions).toEqual([action]);
  });

  it("keeps the keys already obtained", () => {
    const action = enqueueIncident(input, {
      driverId: DRIVER_ID,
      id: "report-1",
    });

    expect(action.files[0]?.fileKey).toBe("incidents/key-1");
  });

  it("does not queue the same report twice", () => {
    const first = enqueueIncident(input, { driverId: DRIVER_ID, id: "r" });
    const second = enqueueIncident(input, { driverId: DRIVER_ID, id: "r" });

    expect(second).toBe(first);
    expect(useQueueStore.getState().actions).toHaveLength(1);
  });

  it("queues two different reports side by side", () => {
    enqueueIncident(input, { driverId: DRIVER_ID, id: "a" });
    enqueueIncident(input, { driverId: DRIVER_ID, id: "b" });

    expect(useQueueStore.getState().actions).toHaveLength(2);
  });
});
