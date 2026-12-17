import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { createElement, type ReactNode } from "react";

import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { useQueueStore } from "@/offline/queue-store";
import { driverAccountFixture } from "@/test/auth-fixtures";
import {
  atPickupOrder,
  enRoutePickupOrder,
  inTransitOrder,
  loadingOrder,
} from "@/test/order-fixtures";
import { queuedStatus } from "@/test/queue-fixtures";
import { apiUrl, server } from "@/test/server";

import { NOT_SAVED_MESSAGE, useAdvanceOrder } from "./advance-order";
import type { Order } from "./types";

function setup({ withAccount = true } = {}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  if (withAccount)
    client.setQueryData(CURRENT_ACCOUNT_KEY, driverAccountFixture);
  const wrapper = ({ children }: { children: ReactNode }): React.JSX.Element =>
    createElement(QueryClientProvider, { client }, children);
  return { wrapper };
}

const queued = () => useQueueStore.getState().actions;

describe("useAdvanceOrder", () => {
  it.each([
    [enRoutePickupOrder, "AT_PICKUP"],
    [atPickupOrder, "LOADING"],
    [loadingOrder, "IN_TRANSIT"],
    [inTransitOrder, "AT_DELIVERY"],
  ] as [Order, string][])(
    "queues the status that follows %#, for the driver, without calling the back",
    async (order, expected) => {
      const { result } = await renderHook(
        () => useAdvanceOrder(order),
        setup(),
      );

      await act(async () => result.current.advance());

      expect(queued()).toHaveLength(1);
      expect(queued()[0]).toMatchObject({
        kind: "order-status",
        orderId: order.id,
        status: expected,
        driverId: driverAccountFixture.id,
        attempts: 0,
      });
    },
  );

  it("queues one change however many times it is tapped before the screen moves on", async () => {
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      setup(),
    );

    await act(async () => {
      result.current.advance();
      result.current.advance();
    });

    expect(queued()).toHaveLength(1);
  });

  describe("the time of the change (#215)", () => {
    afterEach(() => {
      onlineManager.setOnline(true);
      jest.useRealTimers();
    });

    it("keeps the time of the tap when there is no connection", async () => {
      jest.useFakeTimers({ now: Date.parse("2026-11-26T20:05:00.000Z") });
      onlineManager.setOnline(false);
      const { result } = await renderHook(
        () => useAdvanceOrder(enRoutePickupOrder),
        setup(),
      );

      await act(async () => result.current.advance());

      expect(queued()[0]).toMatchObject({
        occurredAt: "2026-11-26T20:05:00.000Z",
      });
    });

    it("keeps the time of the tap while the order's queue is failing for lack of network", async () => {
      jest.useFakeTimers({ now: Date.parse("2026-11-26T20:25:00.000Z") });
      const waiting = queuedStatus({
        driverId: driverAccountFixture.id,
        orderId: atPickupOrder.id,
      });
      useQueueStore.setState({ actions: [waiting] });
      useQueueStore.getState().recordAttempt([waiting.id], { offline: true });
      const { result } = await renderHook(
        () => useAdvanceOrder(atPickupOrder),
        setup(),
      );

      await act(async () => result.current.advance());

      expect(queued()[1]).toMatchObject({
        status: "LOADING",
        occurredAt: "2026-11-26T20:25:00.000Z",
      });
    });

    it("keeps no time when there is a connection", async () => {
      const { result } = await renderHook(
        () => useAdvanceOrder(enRoutePickupOrder),
        setup(),
      );

      await act(async () => result.current.advance());

      expect(queued()).toHaveLength(1);
      expect(queued()[0]).not.toHaveProperty("occurredAt");
    });
  });

  it("reads the driver from the server when the account is not cached", async () => {
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      setup({ withAccount: false }),
    );

    await act(async () => result.current.advance());

    await waitFor(() => expect(queued()).toHaveLength(1));
    expect(queued()[0]?.driverId).toBe(driverAccountFixture.id);
  });

  it("says the change was not saved when the driver cannot be identified", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get(apiUrl("/auth/me"), () =>
        HttpResponse.json({ message: "down" }, { status: 500 }),
      ),
    );
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      setup({ withAccount: false }),
    );

    await act(async () => result.current.advance());

    await waitFor(() => expect(result.current.failure).toBe(NOT_SAVED_MESSAGE));
    expect(queued()).toEqual([]);
    logged.mockRestore();
  });
});
