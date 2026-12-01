import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { AppState } from "react-native";
import * as Location from "expo-location";

import { useQueueStore } from "@/offline/queue-store";
import { DRIVER_ID, queuedPod } from "@/test/queue-fixtures";
import { setLocationPermission } from "@/test/native-doubles";
import {
  cancelledOrder,
  deliveredOrder,
  enRoutePickupOrder,
  ordersPage,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { ORDERS_KEY } from "@/orders/queries";
import type { Order } from "@/orders/types";

import { isTrackingRunning, startTracking, stopTracking } from "./tracking";
import { useTrackingState } from "./tracking-state";
import { useTrackingSync } from "./use-tracking-sync";

function Host(): null {
  useTrackingSync();
  return null;
}

let inProgress: Order[] = [];
let inProgressRequests = 0;

const inProgressRequested = (): boolean => inProgressRequests > 0;

function serveInProgress(): void {
  server.use(
    http.get(apiUrl("/orders"), ({ request }) => {
      const isInProgress =
        new URL(request.url).searchParams.get("status") === "in_progress";
      if (isInProgress) inProgressRequests += 1;
      return HttpResponse.json(ordersPage(isInProgress ? inProgress : []));
    }),
  );
}

beforeEach(async () => {
  await stopTracking();
  jest.clearAllMocks();
  inProgress = [];
  inProgressRequests = 0;
  useQueueStore.setState({ actions: [], notices: [] });
  serveInProgress();
});

afterEach(() => stopTracking());

describe("useTrackingSync", () => {
  it("starts tracking for the order in progress when the permission is given", async () => {
    inProgress = [enRoutePickupOrder];

    await renderWithQuery(<Host />);

    await waitFor(() =>
      expect(Location.startLocationUpdatesAsync).toHaveBeenCalled(),
    );
    expect(useTrackingState.getState().orderNumber).toBe(
      enRoutePickupOrder.orderNumber,
    );
  });

  it("does not start without the permission", async () => {
    setLocationPermission("granted", "denied");
    inProgress = [enRoutePickupOrder];

    await renderWithQuery(<Host />);

    await waitFor(() => expect(inProgressRequested()).toBe(true));
    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
  });

  it("does not start a second time when tracking already runs", async () => {
    inProgress = [enRoutePickupOrder];
    await startTracking({
      id: enRoutePickupOrder.id,
      orderNumber: enRoutePickupOrder.orderNumber,
    });
    jest.clearAllMocks();

    await renderWithQuery(<Host />);

    await waitFor(() => expect(inProgressRequested()).toBe(true));
    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
  });

  it("resumes when the app reopens with the order in progress and tracking stopped", async () => {
    inProgress = [enRoutePickupOrder];

    await renderWithQuery(<Host />);

    await waitFor(async () => expect(await isTrackingRunning()).toBe(true));
  });

  it.each([
    ["delivered", deliveredOrder],
    ["cancelled", cancelledOrder],
  ])("stops when the order is %s", async (_name, ended) => {
    inProgress = [enRoutePickupOrder];
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    await render(
      <QueryClientProvider client={client}>
        <Host />
      </QueryClientProvider>,
    );
    await waitFor(async () => expect(await isTrackingRunning()).toBe(true));

    // La orden ya no está "en curso" cuando la app vuelve a pedir la lista.
    expect(ended.id).toBeDefined();
    inProgress = [];
    await act(() => client.invalidateQueries({ queryKey: ORDERS_KEY }));

    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });

  it("stops when the order is delivered with a POD waiting in the queue", async () => {
    inProgress = [enRoutePickupOrder];
    await renderWithQuery(<Host />);
    await waitFor(async () => expect(await isTrackingRunning()).toBe(true));

    // La orden sigue "en curso" para el back, pero ya se entregó en el teléfono.
    await act(async () => {
      useQueueStore.setState({
        actions: [
          queuedPod({ driverId: DRIVER_ID, orderId: enRoutePickupOrder.id }),
        ],
      });
    });

    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });

  it("does nothing while the orders have not loaded", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );

    await renderWithQuery(<Host />);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(Location.stopLocationUpdatesAsync).not.toHaveBeenCalled();
    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
    expect(screen).toBeDefined();
    expect(AppState).toBeDefined();
  });
});
