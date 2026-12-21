import { onlineManager } from "@tanstack/react-query";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { http, HttpResponse } from "msw";
import {
  AppState,
  type AppStateStatus,
  type NativeEventSubscription,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { connectAppFocus } from "@/api/app-focus";
import { useQueueStore } from "@/offline/queue-store";
import { driverAccountFixture } from "@/test/auth-fixtures";
import {
  fix,
  movePosition,
  setLastKnownPosition,
  setLocationPermission,
  setLocationServices,
} from "@/test/native-doubles";
import {
  enRoutePickupOrder,
  inTransitOrder,
  loadingOrder,
} from "@/test/order-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { swipeNextStep } from "@/test/swipe-next-step";

import { ActiveOrderScreen } from "./active-order-screen";
import type { Order } from "./types";

jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

const AT_PICKUP_SITE = fix(-37.8, 144.78);
const AT_DELIVERY_SITE = fix(-37.81, 144.96);
// Unos 12,5 km al sur del retiro.
const FAR_FROM_PICKUP = fix(-37.9124, 144.78);
const TURN_ON = "Turn on location to confirm your arrival";

let sent: unknown[] = [];

async function renderActive(order: Order): Promise<void> {
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)),
    http.get(apiUrl("/tracking/order/:id/eta"), () => HttpResponse.json(null)),
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json(order);
    }),
  );
  await renderWithQuery(
    <GestureHandlerRootView>
      <QueueDrainHost />
      <ActiveOrderScreen orderId={order.id} />
    </GestureHandlerRootView>,
  );
}

const slider = (name: string) => screen.findByRole("button", { name });

beforeEach(() => {
  sent = [];
});

afterEach(() => onlineManager.setOnline(true));

describe.each([
  [enRoutePickupOrder, "Arrived at Pickup", AT_PICKUP_SITE, "12 Dohertys Rd"],
  [inTransitOrder, "Arrived at Delivery", AT_DELIVERY_SITE, "88 Swanston St"],
])("%#: arrival gate", (order, label, onSite, address) => {
  it(`disables ${label} far from the site and says how far`, async () => {
    setLastKnownPosition(
      fix(onSite.coords.latitude - 0.1124, onSite.coords.longitude),
    );
    await renderActive(order);

    expect(
      await screen.findByText(`You're 12.5 km from ${address}`),
    ).toBeOnTheScreen();
    expect(await slider(label)).toBeDisabled();
    await swipeNextStep(await slider(label));
    expect(useQueueStore.getState().actions).toEqual([]);
    expect(sent).toEqual([]);
  });

  it(`enables ${label} on site and sends the position of the tap`, async () => {
    setLastKnownPosition(onSite);
    await renderActive(order);

    await waitFor(async () => expect(await slider(label)).toBeEnabled());
    await swipeNextStep(await slider(label));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      location: {
        lat: onSite.coords.latitude,
        lng: onSite.coords.longitude,
        accuracy: 10,
      },
    });
  });

  it(`disables ${label} without a position`, async () => {
    setLocationServices(false);
    await renderActive(order);

    expect(await screen.findByText(TURN_ON)).toBeOnTheScreen();
    expect(await slider(label)).toBeDisabled();
  });

  it(`disables ${label} without the location permission`, async () => {
    setLocationPermission("denied");
    setLastKnownPosition(onSite);
    await renderActive(order);

    expect(await screen.findByText(TURN_ON)).toBeOnTheScreen();
    expect(await slider(label)).toBeDisabled();
  });
});

describe("arrival gate while driving and offline", () => {
  it("enables the slider once the driver reaches the site", async () => {
    setLastKnownPosition(FAR_FROM_PICKUP);
    await renderActive(enRoutePickupOrder);
    await screen.findByText("You're 12.5 km from 12 Dohertys Rd");

    await act(async () => movePosition(AT_PICKUP_SITE));

    expect(await slider("Arrived at Pickup")).toBeEnabled();
    expect(screen.queryByText(/You're .* from/)).not.toBeOnTheScreen();
  });

  it("keeps the position of the tap in the queue and sends it later", async () => {
    setLastKnownPosition(AT_PICKUP_SITE);
    await renderActive(enRoutePickupOrder);
    await waitFor(async () =>
      expect(await slider("Arrived at Pickup")).toBeEnabled(),
    );
    await act(async () => onlineManager.setOnline(false));

    await swipeNextStep(await slider("Arrived at Pickup"));
    await act(async () => movePosition(FAR_FROM_PICKUP));
    await act(async () => onlineManager.setOnline(true));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      location: { lat: -37.8, lng: 144.78 },
    });
  });
});

describe("arrival gate after coming back to the app", () => {
  it("forgets the old position until it knows where the phone is", async () => {
    const listeners: ((status: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_, listener) => {
        listeners.push(listener);
        return { remove: () => {} } as NativeEventSubscription;
      });
    setLastKnownPosition(AT_PICKUP_SITE);
    await renderActive(enRoutePickupOrder);
    await waitFor(async () =>
      expect(await slider("Arrived at Pickup")).toBeEnabled(),
    );

    setLastKnownPosition(null);
    await act(async () => {
      for (const listener of listeners) listener("active");
    });

    expect(await slider("Arrived at Pickup")).toBeDisabled();
    await act(async () => movePosition(FAR_FROM_PICKUP));
    expect(
      await screen.findByText("You're 12.5 km from 12 Dohertys Rd"),
    ).toBeOnTheScreen();
    jest.restoreAllMocks();
  });
});

describe("arrival gate before the permission was asked", () => {
  it("explains it, asks for it and enables the slider on site", async () => {
    setLocationPermission("undetermined");
    setLastKnownPosition(AT_PICKUP_SITE);
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockImplementationOnce(async () => {
        setLocationPermission("granted");
        return Location.getForegroundPermissionsAsync();
      });
    await renderActive(enRoutePickupOrder);

    expect(await slider("Arrived at Pickup")).toBeDisabled();
    await userEvent.press(
      await screen.findByRole("button", { name: "Continue" }),
    );

    await waitFor(async () =>
      expect(await slider("Arrived at Pickup")).toBeEnabled(),
    );
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  });
});

describe("arrival gate with the skip-location-check switch", () => {
  const SKIP_NOTICE = "Test mode: location check is off";
  const account = (skipLocationCheck: boolean) =>
    http.get(apiUrl("/auth/me"), () =>
      HttpResponse.json({ ...driverAccountFixture, skipLocationCheck }),
    );

  it("enables the slider far from the site and shows the notice", async () => {
    server.use(account(true));
    setLastKnownPosition(FAR_FROM_PICKUP);
    await renderActive(enRoutePickupOrder);

    expect(await screen.findByText(SKIP_NOTICE)).toBeOnTheScreen();
    expect(await slider("Arrived at Pickup")).toBeEnabled();
    expect(screen.queryByText(/You're .* from/)).not.toBeOnTheScreen();
  });

  it("enables the slider without a position", async () => {
    server.use(account(true));
    setLocationServices(false);
    await renderActive(enRoutePickupOrder);

    expect(await screen.findByText(SKIP_NOTICE)).toBeOnTheScreen();
    expect(await slider("Arrived at Pickup")).toBeEnabled();
    expect(screen.queryByText(TURN_ON)).not.toBeOnTheScreen();
  });

  it("still blocks far from the site, with no notice, when it is off", async () => {
    server.use(account(false));
    setLastKnownPosition(FAR_FROM_PICKUP);
    await renderActive(enRoutePickupOrder);

    expect(
      await screen.findByText("You're 12.5 km from 12 Dohertys Rd"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(SKIP_NOTICE)).not.toBeOnTheScreen();
    expect(await slider("Arrived at Pickup")).toBeDisabled();
  });

  it("blocks again after the profile is refreshed on returning to the app", async () => {
    const listeners: ((status: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_, listener) => {
        listeners.push(listener);
        return { remove: () => {} } as NativeEventSubscription;
      });
    server.use(account(true));
    setLastKnownPosition(FAR_FROM_PICKUP);
    const disconnect = connectAppFocus();
    await renderActive(enRoutePickupOrder);
    await waitFor(async () =>
      expect(await slider("Arrived at Pickup")).toBeEnabled(),
    );

    server.use(account(false));
    await act(async () => {
      for (const listener of listeners) listener("background");
      for (const listener of listeners) listener("active");
    });

    expect(
      await screen.findByText("You're 12.5 km from 12 Dohertys Rd"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(SKIP_NOTICE)).not.toBeOnTheScreen();
    expect(await slider("Arrived at Pickup")).toBeDisabled();
    disconnect();
    jest.restoreAllMocks();
  });

  it("keeps requiring the pickup evidence", async () => {
    server.use(
      account(true),
      http.get(apiUrl("/orders/:id/evidence"), () => HttpResponse.json([])),
    );
    setLastKnownPosition(FAR_FROM_PICKUP);
    await renderActive(loadingOrder);

    expect(await screen.findByText(SKIP_NOTICE)).toBeOnTheScreen();
    await waitFor(async () =>
      expect(await slider("Depart to Delivery")).toBeDisabled(),
    );
  });
});
