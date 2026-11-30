import { queuedStatus as queued } from "@/test/queue-fixtures";
import { enRoutePickupOrder } from "@/test/order-fixtures";

import { applyPendingChanges, pendingCountFor } from "./pending";

import type { QueuedAction } from "./types";

// Las acciones de estos tests son de la orden que se les pasa.
const forOrder = (overrides: Partial<QueuedAction> = {}): QueuedAction =>
  queued({ orderId: enRoutePickupOrder.id, ...overrides });

describe("applyPendingChanges", () => {
  it("returns the order untouched and not pending when nothing is queued", () => {
    const result = applyPendingChanges(enRoutePickupOrder, []);

    expect(result.status).toBe("EN_ROUTE_PICKUP");
    expect(result.hasPendingSync).toBe(false);
    expect(result.pendingSteps).toEqual([]);
  });

  it("applies the last pending change of the order and marks it pending", () => {
    const first = forOrder({ status: "AT_PICKUP" });
    const second = forOrder({ status: "LOADING" });

    const result = applyPendingChanges(enRoutePickupOrder, [first, second]);

    expect(result.status).toBe("LOADING");
    expect(result.hasPendingSync).toBe(true);
  });

  it("lists each pending step with the time of the tap", () => {
    const tap = forOrder({
      status: "AT_PICKUP",
      createdAt: "2026-11-26T22:15:00.000Z",
    });

    const result = applyPendingChanges(enRoutePickupOrder, [tap]);

    expect(result.pendingSteps).toEqual([
      { status: "AT_PICKUP", tappedAt: "2026-11-26T22:15:00.000Z" },
    ]);
  });

  it("ignores changes that belong to another order", () => {
    const other = forOrder({ orderId: "another-order", status: "AT_PICKUP" });

    const result = applyPendingChanges(enRoutePickupOrder, [other]);

    expect(result.status).toBe("EN_ROUTE_PICKUP");
    expect(result.hasPendingSync).toBe(false);
  });

  it("does not mutate the order or the queue it receives", () => {
    const queue = [forOrder({ status: "AT_PICKUP" })];
    const before = JSON.stringify([enRoutePickupOrder, queue]);

    applyPendingChanges(enRoutePickupOrder, queue);

    expect(JSON.stringify([enRoutePickupOrder, queue])).toBe(before);
  });
});

describe("pendingCountFor", () => {
  it("counts only the changes of that driver", () => {
    const queue = [
      forOrder({ driverId: "driver-a" }),
      forOrder({ driverId: "driver-a" }),
      forOrder({ driverId: "driver-b" }),
    ];

    expect(pendingCountFor("driver-a", queue)).toBe(2);
    expect(pendingCountFor("driver-c", queue)).toBe(0);
  });
});
