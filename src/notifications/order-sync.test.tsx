import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  ORDERS_IN_PROGRESS_KEY,
  ORDERS_TODAY_KEY,
  orderKey,
} from "@/orders/queries";
import {
  emptyNotificationsPage,
  notification,
} from "@/test/notification-fixtures";
import { apiUrl, server } from "@/test/server";

import {
  RECENT_NOTIFICATIONS_KEY,
  useOrderNotificationSync,
} from "./order-sync";
import { UNREAD_REFRESH_MS, type AppNotification } from "./queries";

let unread: AppNotification[] = [];
let searches: URLSearchParams[] = [];

const existing = notification({
  id: "old",
  type: "order_assigned",
  metadata: { orderId: "order-0" },
});
const incoming = (type: string, id = "new") =>
  notification({ id, type, metadata: { orderId: "order-9" } });

function Host(): null {
  useOrderNotificationSync();
  return null;
}

async function mount(initial: AppNotification[]) {
  unread = initial;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const invalidate = jest.spyOn(client, "invalidateQueries");
  const view = await render(
    <QueryClientProvider client={client}>
      <Host />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(client.getQueryState(RECENT_NOTIFICATIONS_KEY)?.status).toBe(
      "success",
    ),
  );
  const keys = () =>
    invalidate.mock.calls
      .map(([filters]) => filters?.queryKey)
      .filter((key) => key?.[0] === "orders");
  const firstLoadKeys = keys();
  invalidate.mockClear();
  const poll = async (next: AppNotification[]) => {
    unread = next;
    await act(() =>
      client.refetchQueries({ queryKey: RECENT_NOTIFICATIONS_KEY }),
    );
  };
  return { client, firstLoadKeys, keys, poll, view };
}

beforeEach(() => {
  searches = [];
  server.use(
    http.get(apiUrl("/notifications"), ({ request }) => {
      searches.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        ...emptyNotificationsPage,
        items: unread,
        total: unread.length,
      });
    }),
  );
});

afterEach(() => jest.useRealTimers());

describe("useOrderNotificationSync", () => {
  // Si pidiera solo las no leídas, una que el conductor abre antes del
  // siguiente sondeo nunca se vería.
  it("asks for read and unread notifications", async () => {
    await mount([]);

    expect(searches[0]?.has("unread")).toBe(false);
  });

  it("invalidates for a notification the driver read before the next poll", async () => {
    const { keys, poll } = await mount([]);

    await poll([{ ...incoming("order_assigned"), read: true }]);

    await waitFor(() => expect(keys()).toHaveLength(3));
  });

  it("invalidates when the first answer that arrives comes after a failure", async () => {
    server.use(
      http.get(
        apiUrl("/notifications"),
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await render(
      <QueryClientProvider client={client}>
        <Host />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(client.getQueryState(RECENT_NOTIFICATIONS_KEY)?.status).toBe(
        "error",
      ),
    );
    unread = [incoming("order_assigned")];

    await act(() =>
      client.refetchQueries({ queryKey: RECENT_NOTIFICATIONS_KEY }),
    );

    await waitFor(() =>
      expect(invalidate.mock.calls.map(([f]) => f?.queryKey)).toEqual([
        ORDERS_TODAY_KEY,
        ORDERS_IN_PROGRESS_KEY,
        orderKey("order-9"),
      ]),
    );
  });

  it.each(["order_assigned", "order_cancelled"])(
    "invalidates Home, orders in progress and that order on a new %s",
    async (type) => {
      const { keys, poll } = await mount([existing]);

      await poll([incoming(type), existing]);

      await waitFor(() =>
        expect(keys()).toEqual([
          ORDERS_TODAY_KEY,
          ORDERS_IN_PROGRESS_KEY,
          orderKey("order-9"),
        ]),
      );
    },
  );

  it("does not invalidate for what was already unread on the first load", async () => {
    const { firstLoadKeys } = await mount([existing]);

    expect(firstLoadKeys).toEqual([]);
  });

  it("does not invalidate for a new notification of another type", async () => {
    const { keys, poll } = await mount([]);

    await poll([incoming("fatigue_warning")]);

    expect(keys()).toEqual([]);
  });

  it("invalidates once for the same notification across polls", async () => {
    const { keys, poll } = await mount([]);
    await poll([incoming("order_assigned")]);
    await waitFor(() => expect(keys()).toHaveLength(3));

    await poll([incoming("order_assigned"), incoming("payout_paid", "p")]);

    expect(keys()).toHaveLength(3);
  });

  it.each([
    ["null", null],
    ["without orderId", {}],
    ["with a non-text orderId", { orderId: 7 }],
  ])("still refreshes both lists when metadata is %s", async (_n, metadata) => {
    const { keys, poll } = await mount([]);

    await poll([notification({ id: "x", type: "order_cancelled", metadata })]);

    await waitFor(() =>
      expect(keys()).toEqual([ORDERS_TODAY_KEY, ORDERS_IN_PROGRESS_KEY]),
    );
  });

  it("polls every minute, whatever screen is on top", async () => {
    jest.useFakeTimers({
      advanceTimers: true,
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
    await mount([]);
    const before = searches.length;

    await act(async () => {
      jest.advanceTimersByTime(UNREAD_REFRESH_MS);
    });

    await waitFor(() => expect(searches.length).toBe(before + 1));
  });
});
