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

import { RECENT_UNREAD_KEY, useOrderNotificationSync } from "./order-sync";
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
    expect(client.getQueryState(RECENT_UNREAD_KEY)?.status).toBe("success"),
  );
  invalidate.mockClear();
  const keys = () =>
    invalidate.mock.calls
      .map(([filters]) => filters?.queryKey)
      .filter((key) => key?.[0] === "orders");
  const poll = async (next: AppNotification[]) => {
    unread = next;
    await act(() => client.refetchQueries({ queryKey: RECENT_UNREAD_KEY }));
  };
  return { client, keys, poll, view };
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
  it("asks only for unread notifications", async () => {
    await mount([]);

    expect(searches[0]?.get("unread")).toBe("true");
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
    const { keys, poll } = await mount([existing]);

    await poll([existing]);

    expect(keys()).toEqual([]);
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
