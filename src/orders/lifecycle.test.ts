import {
  isAtOrAfter,
  isInProgress,
  nextStatusOf,
  tripStepOf,
  TRIP_STEPS,
} from "./lifecycle";
import type { OrderStatus } from "./types";

describe("tripStepOf", () => {
  it.each([
    ["ACCEPTED", "Accepted", "Start trip to pickup", "pickup"],
    ["EN_ROUTE_PICKUP", "En route to pickup", "Arrived at Pickup", "pickup"],
    ["AT_PICKUP", "At pickup", "Start Loading", "pickup"],
    ["LOADING", "Loading", "Depart to Delivery", "pickup"],
    ["IN_TRANSIT", "In transit", "Arrived at Delivery", "delivery"],
    ["AT_DELIVERY", "At delivery", "Complete delivery (POD)", "delivery"],
  ] as const)("describes %s", (status, label, button, stop) => {
    const step = tripStepOf(status);
    expect(step?.status).toBe(status);
    expect(step?.label).toBe(label);
    expect(step?.nextAction.label).toBe(button);
    expect(step?.stop).toBe(stop);
  });

  it.each([
    "ASSIGNED",
    "DELIVERED",
    "CANCELLED",
    "CREATED",
    "DISPUTED",
  ] as const)("has no step for %s", (status) => {
    expect(tripStepOf(status)).toBeNull();
  });

  it("lists the five trip statuses in order", () => {
    expect(TRIP_STEPS).toEqual([
      "EN_ROUTE_PICKUP",
      "AT_PICKUP",
      "LOADING",
      "IN_TRANSIT",
      "AT_DELIVERY",
    ]);
  });
});

describe("nextStatusOf", () => {
  it.each([
    ["ACCEPTED", "EN_ROUTE_PICKUP"],
    ["EN_ROUTE_PICKUP", "AT_PICKUP"],
    ["AT_PICKUP", "LOADING"],
    ["LOADING", "IN_TRANSIT"],
    ["IN_TRANSIT", "AT_DELIVERY"],
    ["AT_DELIVERY", "POD"],
  ] as const)("moves %s to %s", (status, next) => {
    expect(nextStatusOf(status)).toBe(next);
  });

  it.each(["ASSIGNED", "DELIVERED", "CANCELLED"] as const)(
    "returns null for %s",
    (status) => {
      expect(nextStatusOf(status)).toBeNull();
    },
  );
});

describe("isInProgress", () => {
  it.each([
    "ACCEPTED",
    "EN_ROUTE_PICKUP",
    "AT_PICKUP",
    "LOADING",
    "IN_TRANSIT",
    "AT_DELIVERY",
  ] as const)("is true for %s", (status) => {
    expect(isInProgress(status)).toBe(true);
  });

  it.each(["ASSIGNED", "DELIVERED", "CANCELLED"] as const)(
    "is false for %s",
    (status) => {
      expect(isInProgress(status)).toBe(false);
    },
  );
});

describe("isAtOrAfter", () => {
  it("is true for the same status", () => {
    expect(isAtOrAfter("LOADING", "LOADING")).toBe(true);
  });

  it("is true when the order is already past the requested step", () => {
    expect(isAtOrAfter("IN_TRANSIT", "AT_PICKUP")).toBe(true);
    expect(isAtOrAfter("DELIVERED", "AT_DELIVERY")).toBe(true);
  });

  it("is false when the order is still before the requested step", () => {
    expect(isAtOrAfter("AT_PICKUP", "LOADING")).toBe(false);
    expect(isAtOrAfter("ASSIGNED", "ACCEPTED")).toBe(false);
  });

  it("is false for an order that left the trip without delivering", () => {
    const cancelled: OrderStatus = "CANCELLED";
    expect(isAtOrAfter(cancelled, "AT_PICKUP")).toBe(false);
  });
});
