import type { UseQueryResult } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { ApiFailure } from "@/api/api-failure";

import {
  acceptedOrder,
  etaFixture,
  ordersPage,
  yesterdayInProgressOrder,
} from "@/test/order-fixtures";
import { itRejectsWithApiFailure } from "@/test/failure-kinds";
import { apiUrl, server } from "@/test/server";

import {
  ETA_REFRESH_MS,
  fetchEta,
  fetchInProgressOrders,
  fetchOrder,
  fetchTodayOrders,
  ORDERS_KEY,
  ORDERS_PAGE_LIMIT,
  OrdersTruncatedError,
  OrderUnavailableError,
  orderViewState,
} from "./queries";

// Viernes 27 de noviembre de 2026, 12:35 en Melbourne (UTC+11).
const NOW = new Date("2026-11-27T01:35:00.000Z");

function captureOrdersSearch(body: unknown): { params: () => URLSearchParams } {
  let search = new URLSearchParams();
  server.use(
    http.get(apiUrl("/orders"), ({ request }) => {
      search = new URL(request.url).searchParams;
      return HttpResponse.json(body as Record<string, unknown>);
    }),
  );
  return { params: () => search };
}

describe("constants", () => {
  it("exposes the keys and limits the screens rely on", () => {
    expect(ORDERS_KEY).toEqual(["orders"]);
    expect(ORDERS_PAGE_LIMIT).toBe(100);
    expect(ETA_REFRESH_MS).toBe(60_000);
  });
});

describe("fetchTodayOrders", () => {
  it("asks for the Melbourne day sorted by pickup window", async () => {
    const seen = captureOrdersSearch(ordersPage([acceptedOrder]));

    const orders = await fetchTodayOrders(NOW);

    expect(orders).toEqual([acceptedOrder]);
    expect(seen.params().get("from")).toBe("2026-11-26T13:00:00.000Z");
    expect(seen.params().get("to")).toBe("2026-11-27T12:59:59.999Z");
    expect(seen.params().get("sort")).toBe("pickupWindowStart");
    expect(seen.params().get("page")).toBe("1");
    expect(seen.params().get("limit")).toBe("100");
  });

  it("throws on a non-2xx response", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );

    await expect(fetchTodayOrders(NOW)).rejects.toThrow(/500/);
  });

  it("throws a named error when the list is cut at the limit", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ ...ordersPage([acceptedOrder]), total: 101 }),
      ),
    );

    const error = await fetchTodayOrders(NOW).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(OrdersTruncatedError);
    expect((error as Error).name).toBe("OrdersTruncatedError");
  });
});

describe("fetchInProgressOrders", () => {
  it("asks for the in_progress alias with no dates", async () => {
    const seen = captureOrdersSearch(ordersPage([yesterdayInProgressOrder]));

    const orders = await fetchInProgressOrders();

    expect(orders).toEqual([yesterdayInProgressOrder]);
    expect(seen.params().get("status")).toBe("in_progress");
    expect(seen.params().get("from")).toBeNull();
    expect(seen.params().get("to")).toBeNull();
    expect(seen.params().get("limit")).toBe("100");
  });

  it("throws on a non-2xx response", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ message: "down" }, { status: 503 }),
      ),
    );

    await expect(fetchInProgressOrders()).rejects.toThrow(/503/);
  });

  it("throws a named error when total passes the limit", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ ...ordersPage([]), total: 250 }),
      ),
    );

    await expect(fetchInProgressOrders()).rejects.toBeInstanceOf(
      OrdersTruncatedError,
    );
  });
});

describe("fetchOrder", () => {
  it("returns one order by id", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), ({ params }) =>
        HttpResponse.json({ ...acceptedOrder, id: params.id as string }),
      ),
    );

    const order = await fetchOrder("order-9");

    expect(order.id).toBe("order-9");
  });

  it("throws on a 404", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ message: "not found" }, { status: 404 }),
      ),
    );

    await expect(fetchOrder("missing")).rejects.toThrow(/404/);
  });
});

describe("fetchEta", () => {
  it("returns the ETA of the order", async () => {
    let id: string | undefined;
    server.use(
      http.get(apiUrl("/tracking/order/:id/eta"), ({ params }) => {
        id = params.id as string;
        return HttpResponse.json(etaFixture);
      }),
    );

    await expect(fetchEta("order-1")).resolves.toEqual(etaFixture);
    expect(id).toBe("order-1");
  });

  it("returns null when the back answers null", async () => {
    server.use(
      http.get(apiUrl("/tracking/order/:id/eta"), () =>
        HttpResponse.json(null),
      ),
    );

    await expect(fetchEta("order-1")).resolves.toBeNull();
  });

  it("throws on a non-2xx response", async () => {
    server.use(
      http.get(apiUrl("/tracking/order/:id/eta"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );

    await expect(fetchEta("order-1")).rejects.toThrow(/500/);
  });
});

describe("orders failure kinds", () => {
  describe("today", () =>
    itRejectsWithApiFailure("/orders", () => fetchTodayOrders(NOW)));
  describe("one order", () =>
    itRejectsWithApiFailure("/orders/:id", () => fetchOrder("o1")));
  describe("eta", () =>
    itRejectsWithApiFailure("/tracking/order/:id/eta", () => fetchEta("o1")));
});

describe("orderViewState", () => {
  const failedReload = (error: Error): UseQueryResult<typeof acceptedOrder> =>
    ({
      data: acceptedOrder,
      error,
      status: "error",
      fetchStatus: "idle",
    }) as UseQueryResult<typeof acceptedOrder>;

  it("keeps the order shown when a reload fails", () => {
    expect(
      orderViewState(failedReload(new ApiFailure("server", 500))),
    ).toMatchObject({ status: "ready", data: acceptedOrder });
  });

  it("does not hide behind old data when the order is no longer the driver's", () => {
    const failure = new OrderUnavailableError(new ApiFailure("not-found", 404));

    expect(orderViewState(failedReload(failure))).toEqual({
      status: "error",
      failure,
    });
  });
});
