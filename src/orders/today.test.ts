import {
  acceptedOrder,
  atPickupOrder,
  cancelledOrder,
  deliveredOrder,
  orderFixture,
  yesterdayInProgressOrder,
} from "@/test/order-fixtures";

import { queuedStatus } from "@/test/queue-fixtures";

import { activeOrderOf, buildTodayList, dayCardFor } from "./today";
import type { Order } from "./types";

const HOUR_MS = 3_600_000;
const BASE_START = Date.parse(orderFixture.pickupWindowStart);

// Una orden de la fixture que arranca `hours` horas después de las 9:00 AM.
function order(
  id: string,
  hours: number,
  overrides: Partial<Order> = {},
): Order {
  const start = new Date(BASE_START + hours * HOUR_MS).toISOString();
  return {
    ...orderFixture,
    id,
    orderNumber: `TC-${id}`,
    pickupWindowStart: start,
    pickupWindowEnd: new Date(BASE_START + (hours + 1) * HOUR_MS).toISOString(),
    ...overrides,
  };
}

const badges = (list: ReturnType<typeof buildTodayList>): string[] =>
  list.map((entry) => `${entry.order.id}:${entry.badge}`);

describe("buildTodayList", () => {
  it.each([
    {
      name: "sorts by the start of the pickup window",
      today: [order("late", 5), order("early", 0), order("mid", 2)],
      inProgress: [],
      expected: ["early:next-up", "mid:scheduled", "late:scheduled"],
    },
    {
      name: "marks only the first pending order as next up",
      today: [order("a", 0), order("b", 1), order("c", 2)],
      inProgress: [],
      expected: ["a:next-up", "b:scheduled", "c:scheduled"],
    },
    {
      name: "skips delivered and cancelled orders for next up",
      today: [
        order("done", 0, { status: "DELIVERED" }),
        order("gone", 1, { status: "CANCELLED" }),
        order("p1", 2),
        order("p2", 3),
      ],
      inProgress: [],
      expected: [
        "done:delivered",
        "gone:cancelled",
        "p1:next-up",
        "p2:scheduled",
      ],
    },
    {
      name: "never marks an in-progress order as next up",
      today: [order("moving", 0, { status: "LOADING" }), order("p1", 2)],
      inProgress: [],
      expected: ["moving:in-progress", "p1:next-up"],
    },
    {
      name: "has no next up when nothing is pending",
      today: [order("done", 0, { status: "DELIVERED" })],
      inProgress: [],
      expected: ["done:delivered"],
    },
  ])("$name", ({ today, inProgress, expected }) => {
    expect(badges(buildTodayList(today, inProgress))).toEqual(expected);
  });

  it("joins today and in progress without repeating an id", () => {
    const moving = order("moving", 0, { status: "AT_PICKUP" });
    const list = buildTodayList([moving, order("p1", 2)], [moving]);

    expect(list.map((entry) => entry.order.id)).toEqual(["moving", "p1"]);
  });

  it("includes the in-progress order whose pickup was yesterday", () => {
    const list = buildTodayList([order("p1", 0)], [yesterdayInProgressOrder]);

    expect(badges(list)).toEqual([
      `${yesterdayInProgressOrder.id}:in-progress`,
      "p1:next-up",
    ]);
  });

  it("returns an empty list when there is nothing", () => {
    expect(buildTodayList([], [])).toEqual([]);
  });

  it("labels the fixtures delivered and cancelled", () => {
    const list = buildTodayList([deliveredOrder, cancelledOrder], []);

    expect(list.map((entry) => entry.badge).sort()).toEqual([
      "cancelled",
      "delivered",
    ]);
  });
});

describe("activeOrderOf", () => {
  it("picks the oldest in-progress order by pickup start", () => {
    const newer = order("newer", 1, { status: "LOADING" });
    const older = order("older", 0, { status: "IN_TRANSIT" });

    expect(activeOrderOf(buildTodayList([newer, older], []))?.id).toBe("older");
  });

  it("is null without an in-progress order", () => {
    expect(activeOrderOf(buildTodayList([order("a", 0)], []))).toBeNull();
  });
});

describe("dayCardFor", () => {
  it("is ready with the count and the first pickup while off duty", () => {
    const list = buildTodayList(
      [order("a", 0), order("b", 2), order("c", 4)],
      [],
    );

    expect(dayCardFor("off_duty", list)).toEqual({
      kind: "ready",
      orderCount: 3,
      firstPickup: {
        at: list[0]?.order.pickupWindowStart,
        suburb: "Laverton North",
      },
    });
  });

  it("is ready with no orders while off duty", () => {
    expect(dayCardFor("off_duty", [])).toEqual({
      kind: "ready",
      orderCount: 0,
      firstPickup: null,
    });
  });

  it("shows the in-progress order once the day started", () => {
    const list = buildTodayList([atPickupOrder, order("p1", 3)], []);

    expect(dayCardFor("working", list)).toEqual({
      kind: "in-progress",
      order: atPickupOrder,
      isDayStarted: true,
    });
  });

  it("puts the in-progress order first even when the day has not started", () => {
    const list = buildTodayList([atPickupOrder, order("p1", 3)], []);

    expect(dayCardFor("off_duty", list)).toEqual({
      kind: "in-progress",
      order: atPickupOrder,
      isDayStarted: false,
    });
  });

  it("shows the next order when none is in progress", () => {
    const list = buildTodayList([order("p1", 0), order("p2", 1)], []);

    expect(dayCardFor("working", list)).toEqual({
      kind: "next",
      order: list[0]?.order,
    });
  });

  it("keeps the in-progress order on a break", () => {
    const list = buildTodayList([acceptedOrder], []);

    expect(dayCardFor("on_break", list).kind).toBe("in-progress");
  });

  it.each([
    { name: "no orders", today: [] },
    {
      name: "only delivered and cancelled orders",
      today: [deliveredOrder, cancelledOrder],
    },
  ])("is done once the day started with $name", ({ today }) => {
    expect(dayCardFor("working", buildTodayList(today, []))).toEqual({
      kind: "done",
    });
  });
});

describe("buildTodayList with pending changes", () => {
  it("applies the local status and marks the order pending", () => {
    const waiting = order("waiting", 0, { status: "ACCEPTED" });
    const pending = [
      queuedStatus({ orderId: "waiting", status: "EN_ROUTE_PICKUP" }),
    ];

    const [entry] = buildTodayList([waiting], [], pending);

    expect(entry?.order.status).toBe("EN_ROUTE_PICKUP");
    expect(entry?.badge).toBe("in-progress");
    expect(entry?.hasPendingSync).toBe(true);
  });

  it("leaves the other orders as the back sent them", () => {
    const other = order("other", 0, { status: "ACCEPTED" });

    const [entry] = buildTodayList(
      [other],
      [],
      [queuedStatus({ orderId: "waiting" })],
    );

    expect(entry?.order.status).toBe("ACCEPTED");
    expect(entry?.hasPendingSync).toBe(false);
  });
});
