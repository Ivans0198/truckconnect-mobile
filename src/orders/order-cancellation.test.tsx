import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import {
  RECENT_NOTIFICATIONS_KEY,
  useOrderNotificationSync,
} from "@/notifications/order-sync";
import {
  emptyNotificationsPage,
  notification,
} from "@/test/notification-fixtures";
import {
  cancelledOrder,
  enRoutePickupOrder,
  ordersPage,
} from "@/test/order-fixtures";
import { apiUrl, server } from "@/test/server";
import { isTrackingRunning, stopTracking } from "@/tracking/tracking";
import { useTrackingSync } from "@/tracking/use-tracking-sync";

import { ActiveOrderScreen } from "./active-order-screen";
import type { Order } from "./types";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useIsFocused: () => true,
}));

let order: Order = enRoutePickupOrder;
let hasNotice = false;

function serveBack(): void {
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)),
    http.get(apiUrl("/orders"), () =>
      HttpResponse.json(
        ordersPage(order.status === "CANCELLED" ? [] : [order]),
      ),
    ),
    http.get(apiUrl("/tracking/order/:id/eta"), () => HttpResponse.json(null)),
    http.get(apiUrl("/notifications"), () =>
      HttpResponse.json({
        ...emptyNotificationsPage,
        items: hasNotice
          ? [
              notification({
                id: "n1",
                type: "order_cancelled",
                metadata: { orderId: enRoutePickupOrder.id },
              }),
            ]
          : [],
      }),
    ),
    http.get(apiUrl("/auth/me"), () => HttpResponse.error()),
    http.get(apiUrl("/fatigue/status"), () => HttpResponse.error()),
  );
}

function App({ withSync }: { withSync: boolean }): React.JSX.Element {
  useTrackingSync();
  return (
    <GestureHandlerRootView>
      {withSync && <Sync />}
      <ActiveOrderScreen orderId={enRoutePickupOrder.id} />
    </GestureHandlerRootView>
  );
}

function Sync(): null {
  useOrderNotificationSync();
  return null;
}

async function mount(withSync: boolean): Promise<QueryClient> {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={client}>
      <App withSync={withSync} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("En route to pickup")).toBeOnTheScreen();
  await waitFor(async () => expect(await isTrackingRunning()).toBe(true));
  return client;
}

beforeEach(async () => {
  await stopTracking();
  jest.clearAllMocks();
  order = enRoutePickupOrder;
  hasNotice = false;
  serveBack();
});

afterEach(() => stopTracking());

describe("an order cancelled while the driver is working it", () => {
  it("shows the notice and stops tracking when a new order_cancelled arrives", async () => {
    const client = await mount(true);
    await waitFor(() =>
      expect(client.getQueryState(RECENT_NOTIFICATIONS_KEY)?.status).toBe(
        "success",
      ),
    );

    order = cancelledOrder;
    hasNotice = true;
    await act(() =>
      client.refetchQueries({ queryKey: RECENT_NOTIFICATIONS_KEY }),
    );

    expect(
      await screen.findByText(/TC-1001 was cancelled by the office/),
    ).toBeOnTheScreen();
    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
  });

  it("stops tracking when only the open order was refreshed", async () => {
    const client = await mount(false);

    order = cancelledOrder;
    await act(() =>
      client.refetchQueries({
        queryKey: ["orders", enRoutePickupOrder.id],
        exact: true,
      }),
    );

    expect(
      await screen.findByText(/TC-1001 was cancelled by the office/),
    ).toBeOnTheScreen();
    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
  });
});
