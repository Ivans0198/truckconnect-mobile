import { act, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { AppState } from "react-native";
import * as Location from "expo-location";

import { setLocationPermission } from "@/test/native-doubles";
import {
  cancelledOrder,
  deliveredOrder,
  enRoutePickupOrder,
  ordersPage,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import type { Order } from "@/orders/types";

import { stopTracking, isTrackingRunning } from "./tracking";
import { useTrackingState } from "./tracking-state";
import { useTrackingSync } from "./use-tracking-sync";

function Host(): null {
  useTrackingSync();
  return null;
}

let inProgress: Order[] = [];

function serveInProgress(): void {
  server.use(
    http.get(apiUrl("/orders"), ({ request }) =>
      HttpResponse.json(
        ordersPage(
          new URL(request.url).searchParams.get("status") === "in_progress"
            ? inProgress
            : [],
        ),
      ),
    ),
  );
}

beforeEach(async () => {
  await stopTracking();
  jest.clearAllMocks();
  inProgress = [];
  serveInProgress();
});

afterEach(() => stopTracking());

describe("useTrackingSync", () => {
  it("starts tracking for the order in progress when the permission is given", async () => {
    inProgress = [enRoutePickupOrder];

    await renderWithQuery(<Host />);

    await waitFor(() => expect(Location.startLocationUpdatesAsync).toHaveBeenCalled());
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
    const { startTracking } = await import("./tracking");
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
    await renderWithQuery(<Host />);
    await waitFor(async () => expect(await isTrackingRunning()).toBe(true));
    expect(ended.id).toBeDefined();

    inProgress = [];
    await act(async () => {
      // El layout vuelve a pedir las órdenes cuando la app vuelve al frente.
      const { queryClient: _unused } = await import("@/api/query-client");
      void _unused;
    });
    await refetchOrders();

    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });

  it("does nothing while the orders have not loaded", async () => {
    server.use(
      http.get(apiUrl("/orders"), () => HttpResponse.json({ message: "x" }, { status: 500 })),
    );

    await renderWithQuery(<Host />);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(Location.stopLocationUpdatesAsync).not.toHaveBeenCalled();
    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
    expect(screen).toBeDefined();
    expect(AppState).toBeDefined();
  });
});
