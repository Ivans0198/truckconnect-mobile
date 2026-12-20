import { onlineManager } from "@tanstack/react-query";

import { queuedPod, queuedStatus } from "@/test/queue-fixtures";

import { timeIfOffline } from "./occurred-at";
import { useQueueStore } from "./queue-store";
import type { QueuedAction } from "./types";

const ORDER_ID = "order-1";
const NOW = "2026-11-26T22:40:00.000Z";

function seed(...actions: QueuedAction[]): void {
  useQueueStore.setState({ actions, notices: [] });
}

function timeOf(id: string): string | undefined {
  const action = useQueueStore.getState().actions.find((a) => a.id === id);
  return action?.kind === "incident" || action?.kind === "evidence"
    ? undefined
    : action?.occurredAt;
}

const fail = (action: QueuedAction, offline: boolean) =>
  useQueueStore.getState().recordAttempt([action.id], { offline });

describe("the time of a queued change after a failed attempt", () => {
  it("is the time of the tap when the first attempt had no network", () => {
    const first = queuedStatus();
    seed(first);

    fail(first, true);

    expect(timeOf(first.id)).toBe(first.createdAt);
  });

  it("is not set when the server answered", () => {
    const first = queuedStatus();
    seed(first);

    fail(first, false);

    expect(timeOf(first.id)).toBeUndefined();
  });

  it("is not set when the network drops only after the server had answered", () => {
    const first = queuedStatus();
    seed(first);

    fail(first, false);
    fail(first, true);

    expect(timeOf(first.id)).toBeUndefined();
  });

  it("is also set on a later change of the order already waiting behind it", () => {
    const first = queuedStatus();
    const second = queuedStatus({ status: "LOADING" });
    seed(first, second);

    fail(first, true);

    expect(timeOf(second.id)).toBe(second.createdAt);
  });

  it("is the Submit time for a POD waiting behind it", () => {
    const first = queuedStatus();
    const pod = queuedPod({
      orderId: ORDER_ID,
      submittedAt: "2026-11-26T22:30:00.000Z",
    });
    seed(first, pod);

    fail(first, true);

    expect(timeOf(pod.id)).toBe("2026-11-26T22:30:00.000Z");
  });

  it("is not set on a change of another order", () => {
    const first = queuedStatus();
    const other = queuedStatus({ orderId: "order-2" });
    seed(first, other);

    fail(first, true);

    expect(timeOf(other.id)).toBeUndefined();
  });

  it("is not replaced when it was captured at the tap", () => {
    const first = queuedStatus({ occurredAt: "2026-11-26T20:05:00.000Z" });
    seed(first);

    fail(first, true);

    expect(timeOf(first.id)).toBe("2026-11-26T20:05:00.000Z");
  });
});

describe("timeIfOffline", () => {
  const change = { driverId: queuedStatus().driverId, orderId: ORDER_ID };

  afterEach(() => onlineManager.setOnline(true));

  it("is the given time when the phone says it is offline", () => {
    seed();
    onlineManager.setOnline(false);

    expect(
      timeIfOffline(change, useQueueStore.getState().actions, NOW),
    ).toEqual({ occurredAt: NOW });
  });

  it("is empty with a connection", () => {
    seed();

    expect(
      timeIfOffline(change, useQueueStore.getState().actions, NOW),
    ).toEqual({});
  });

  it("is the given time while the order's queue is failing for lack of network", () => {
    const first = queuedStatus();
    seed(first);
    fail(first, true);

    expect(
      timeIfOffline(change, useQueueStore.getState().actions, NOW),
    ).toEqual({ occurredAt: NOW });
  });

  it("is empty again once the server answers", () => {
    const first = queuedStatus();
    seed(first);
    fail(first, true);
    fail(first, false);

    expect(
      timeIfOffline(change, useQueueStore.getState().actions, NOW),
    ).toEqual({});
  });
});
