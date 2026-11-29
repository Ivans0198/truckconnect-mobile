import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onlineManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { createElement, type ReactNode } from "react";

import {
  atPickupOrder,
  enRoutePickupOrder,
  inTransitOrder,
} from "@/test/order-fixtures";
import { apiUrl, server } from "@/test/server";

import { useAdvanceOrder } from "./advance-order";
import { orderKey } from "./queries";
import type { Order } from "./types";

function setup(order: Order) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  client.setQueryData(orderKey(order.id), order);
  const wrapper = ({ children }: { children: ReactNode }): React.JSX.Element =>
    createElement(QueryClientProvider, { client }, children);
  return { client, wrapper };
}

function serveStatus(
  respond: (status: string) => Response,
  sent: string[] = [],
): string[] {
  server.use(
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      const body = (await request.json()) as { status: string };
      sent.push(body.status);
      return respond(body.status);
    }),
  );
  return sent;
}

afterEach(() => onlineManager.setOnline(true));

describe("useAdvanceOrder", () => {
  it("posts the status that follows the current one", async () => {
    const sent = serveStatus((status) =>
      HttpResponse.json({ ...enRoutePickupOrder, status }),
    );
    const { wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() => expect(result.current.result?.kind).toBe("advanced"));
    expect(sent).toEqual(["AT_PICKUP"]);
  });

  it.each([
    [atPickupOrder, "LOADING"],
    [inTransitOrder, "AT_DELIVERY"],
  ])("moves %s one step", async (order, expected) => {
    const sent = serveStatus((status) =>
      HttpResponse.json({ ...order, status }),
    );
    const { wrapper } = setup(order);
    const { result } = await renderHook(() => useAdvanceOrder(order), {
      wrapper,
    });

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() => expect(result.current.result?.kind).toBe("advanced"));
    expect(sent).toEqual([expected]);
  });

  it("does not send a second change while the first is in flight", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent: string[] = [];
    server.use(
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        sent.push(((await request.json()) as { status: string }).status);
        await gate;
        return HttpResponse.json({
          ...enRoutePickupOrder,
          status: "AT_PICKUP",
        });
      }),
    );
    const { wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
      result.current.advance();
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => {
      result.current.advance();
      release();
    });

    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(sent).toEqual(["AT_PICKUP"]);
  });

  it("invalidates the orders when the change settles", async () => {
    serveStatus((status) =>
      HttpResponse.json({ ...enRoutePickupOrder, status }),
    );
    const { client, wrapper } = setup(enRoutePickupOrder);
    const invalidate = jest.spyOn(client, "invalidateQueries");
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["orders"] }),
    );
  });

  it("puts the order the back returned in the cache, so a tap never repeats a step", async () => {
    serveStatus((status) =>
      HttpResponse.json({ ...enRoutePickupOrder, status }),
    );
    const { client, wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() =>
      expect(
        client.getQueryData<Order>(orderKey(enRoutePickupOrder.id))?.status,
      ).toBe("AT_PICKUP"),
    );
  });

  it("returns the rejection of a cancelled order for the screen", async () => {
    serveStatus(() =>
      HttpResponse.json(
        { statusCode: 400, message: "Order is cancelled" },
        { status: 400 },
      ),
    );
    const { wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() =>
      expect(result.current.result).toEqual({
        kind: "failed",
        error: { kind: "rejected", message: "Order is cancelled" },
      }),
    );
  });

  it("says there is no connection without calling the back", async () => {
    onlineManager.setOnline(false);
    const sent = serveStatus(() => HttpResponse.json(enRoutePickupOrder));
    const { wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() =>
      expect(result.current.result).toEqual({
        kind: "failed",
        error: { kind: "offline" },
      }),
    );
    expect(sent).toEqual([]);
  });

  it("reads a 429 as try again shortly", async () => {
    serveStatus(() => new HttpResponse(null, { status: 429 }));
    const { wrapper } = setup(enRoutePickupOrder);
    const { result } = await renderHook(
      () => useAdvanceOrder(enRoutePickupOrder),
      {
        wrapper,
      },
    );

    await act(async () => {
      result.current.advance();
    });

    await waitFor(() =>
      expect(result.current.result).toEqual({
        kind: "failed",
        error: { kind: "rate-limited" },
      }),
    );
  });
});
