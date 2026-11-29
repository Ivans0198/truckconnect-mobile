import { onlineManager } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import type { AcceptanceBlockReason } from "@/fatigue/order-acceptance";
import { apiUrl, server } from "@/test/server";
import { assignedOrder } from "@/test/order-fixtures";
import { serveAcceptWorld, serverError } from "@/test/accept-world";

import { acceptAndStart, acceptAvailabilityOf } from "./accept-and-start";

afterEach(() => onlineManager.setOnline(true));

describe("acceptAndStart", () => {
  it("accepts and starts the trip when the day is already started", async () => {
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({ kind: "started" });
    expect(world.calls).toEqual(["accept", "status:EN_ROUTE_PICKUP"]);
  });

  it("starts the day first when the driver is off duty", async () => {
    const world = serveAcceptWorld({ day: "off_duty", order: assignedOrder });

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({ kind: "started" });
    expect(world.calls).toEqual([
      "start-day",
      "accept",
      "status:EN_ROUTE_PICKUP",
    ]);
  });

  it("stops at the day start and calls nothing else when it fails", async () => {
    const world = serveAcceptWorld(
      { day: "off_duty", order: assignedOrder },
      { "start-day": serverError() },
    );

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({
      kind: "failed",
      step: "start-day",
      message: "Order is no longer assignable",
    });
    expect(world.calls).toEqual(["start-day"]);
  });

  it("retries from the accept step without starting the day again", async () => {
    const world = serveAcceptWorld(
      { day: "off_duty", order: assignedOrder },
      { accept: serverError() },
    );

    const first = await acceptAndStart(assignedOrder.id);
    const retry = await acceptAndStart(assignedOrder.id);

    expect(first).toMatchObject({ kind: "failed", step: "accept" });
    expect(retry).toEqual({ kind: "started" });
    expect(world.calls).toEqual([
      "start-day",
      "accept",
      "accept",
      "status:EN_ROUTE_PICKUP",
    ]);
  });

  it("retries from the status step without accepting again", async () => {
    const world = serveAcceptWorld(
      { day: "working", order: assignedOrder },
      { status: serverError() },
    );

    const first = await acceptAndStart(assignedOrder.id);
    const retry = await acceptAndStart(assignedOrder.id);

    expect(first).toMatchObject({ kind: "failed", step: "status" });
    expect(retry).toEqual({ kind: "started" });
    expect(world.calls).toEqual([
      "accept",
      "status:EN_ROUTE_PICKUP",
      "status:EN_ROUTE_PICKUP",
    ]);
  });

  it("calls nothing and says offline when there is no network", async () => {
    onlineManager.setOnline(false);
    const world = serveAcceptWorld({ day: "off_duty", order: assignedOrder });

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({ kind: "offline" });
    expect(world.calls).toEqual([]);
  });

  it("says offline when the request itself cannot reach the server", async () => {
    serveAcceptWorld({ day: "working", order: assignedOrder });
    server.use(
      http.post(apiUrl("/orders/:id/accept"), () => HttpResponse.error()),
    );

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({ kind: "offline" });
  });

  it("says rate-limited on a 429", async () => {
    serveAcceptWorld(
      { day: "working", order: assignedOrder },
      { accept: new Response(null, { status: 429 }) },
    );

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toEqual({ kind: "rate-limited", step: "accept" });
  });

  it("does not accept an order that is no longer assigned", async () => {
    const world = serveAcceptWorld({
      day: "working",
      order: { ...assignedOrder, status: "CANCELLED" },
    });

    const outcome = await acceptAndStart(assignedOrder.id);

    expect(outcome).toMatchObject({ kind: "failed", step: "accept" });
    expect(world.calls).toEqual([]);
  });
});

const dailyLimit: AcceptanceBlockReason = { kind: "daily-limit" };

describe("acceptAvailabilityOf", () => {
  const ready = {
    acceptance: { kind: "allowed" } as const,
    dayState: "working" as const,
    otherInProgress: false,
    loadFailed: false,
  };

  it("is available and does not start the day when it is started", () => {
    expect(acceptAvailabilityOf(ready)).toEqual({
      kind: "available",
      startsDay: false,
    });
  });

  it("is available and starts the day when the driver is off duty", () => {
    expect(acceptAvailabilityOf({ ...ready, dayState: "off_duty" })).toEqual({
      kind: "available",
      startsDay: true,
    });
  });

  it("is busy when another order is in progress", () => {
    expect(acceptAvailabilityOf({ ...ready, otherInProgress: true })).toEqual({
      kind: "busy",
    });
  });

  it("is blocked with the reasons of the acceptance rule", () => {
    expect(
      acceptAvailabilityOf({
        ...ready,
        acceptance: { kind: "blocked", reasons: [dailyLimit] },
      }),
    ).toEqual({ kind: "blocked", reasons: [dailyLimit] });
  });

  it("is checking while the rule cannot be evaluated yet", () => {
    expect(
      acceptAvailabilityOf({ ...ready, acceptance: { kind: "unknown" } }),
    ).toEqual({ kind: "checking" });
  });

  it("is checking while the other orders have not loaded", () => {
    expect(acceptAvailabilityOf({ ...ready, otherInProgress: undefined })).toEqual(
      { kind: "checking" },
    );
  });

  it("is check-failed when the data did not load and a load failed", () => {
    expect(
      acceptAvailabilityOf({
        ...ready,
        acceptance: { kind: "unknown" },
        loadFailed: true,
      }),
    ).toEqual({ kind: "check-failed" });
  });
});
