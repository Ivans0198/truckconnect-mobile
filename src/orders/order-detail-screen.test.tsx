import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { http, HttpResponse } from "msw";
import { Linking } from "react-native";

import { serveAcceptWorld, serverError } from "@/test/accept-world";
import { approvedExpiringIn, documentsPage } from "@/test/compliance-fixtures";
import { fatigueStatusFixture } from "@/test/fatigue-fixtures";
import { setLocationPermission } from "@/test/native-doubles";
import {
  acceptedOrder,
  assignedOrder,
  enRoutePickupOrder,
  minimalOrder,
  orderFixture,
  ordersPage,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { ApiFailure } from "@/api/api-failure";
import { loadErrorMessage, RETRY_LABEL } from "@/ui/states/messages";

import { OrderDetailScreen } from "./order-detail-screen";
import { NEUTRAL_STATUS_LABEL } from "./order-status-label";
import type { Order } from "./types";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
  useIsFocused: () => true,
}));

// 8:42 AM en Melbourne: el pickup del fixture abre a las 9:00 AM.
const BEFORE_WINDOW = new Date("2026-11-26T21:42:00.000Z");
const INSIDE_WINDOW = new Date("2026-11-26T22:30:00.000Z");
const AFTER_WINDOW = new Date("2026-11-26T23:30:00.000Z");
const CHECK_DELAY_MS = 300;

function setNow(now: Date): void {
  jest.setSystemTime(now);
}

function serveOrder(order: Order): void {
  server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)));
}

function serveInProgress(items: Order[]): void {
  server.use(
    http.get(apiUrl("/orders"), () => HttpResponse.json(ordersPage(items))),
  );
}

function serveFatigue(overrides: Record<string, unknown> = {}): void {
  server.use(
    http.get(apiUrl("/fatigue/status"), () =>
      HttpResponse.json({ ...fatigueStatusFixture, ...overrides }),
    ),
  );
}

async function renderDetail(order: Order = assignedOrder): Promise<void> {
  serveOrder(order);
  await renderWithQuery(<OrderDetailScreen orderId={order.id} />);
}

const acceptButton = () =>
  screen.getByRole("button", { name: /Accept & Start/ });

beforeEach(() => {
  jest.clearAllMocks();
  mockReplace.mockClear();
  mockPush.mockClear();
  mockBack.mockClear();
  jest.useFakeTimers({
    advanceTimers: true,
    now: BEFORE_WINDOW,
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe("OrderDetailScreen: the header and the pickup notice", () => {
  it("shows Assigned order, the number and the countdown to the pickup", async () => {
    await renderDetail();

    expect(await screen.findByText("Assigned order")).toBeOnTheScreen();
    expect(screen.getByText("TC-1001")).toBeOnTheScreen();
    expect(screen.getByText("Pickup in 18 min")).toBeOnTheScreen();
    expect(screen.getByText("Window opens at 9:00 AM")).toBeOnTheScreen();
  });

  it("says the window is open while it is", async () => {
    setNow(INSIDE_WINDOW);
    await renderDetail();

    expect(await screen.findByText("Pickup window open")).toBeOnTheScreen();
    expect(screen.queryByText(/Pickup in/)).toBeNull();
  });

  it("says when the window closed once it passed", async () => {
    setNow(AFTER_WINDOW);
    await renderDetail();

    expect(
      await screen.findByText("Pickup window closed at 10:00 AM"),
    ).toBeOnTheScreen();
  });

  it("goes back from the back button", async () => {
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalled();
  });
});

describe("OrderDetailScreen: the route preview", () => {
  it("shows the route and the total distance when the order has it", async () => {
    await renderDetail({ ...assignedOrder, estimatedDistanceKm: 42.8 });

    expect(await screen.findByLabelText("Route preview")).toBeOnTheScreen();
    expect(screen.getByText("Total distance")).toBeOnTheScreen();
    expect(screen.getByText("42.8 km")).toBeOnTheScreen();
  });

  it("shows the route without a distance when the order has none", async () => {
    await renderDetail({ ...assignedOrder, estimatedDistanceKm: null });

    expect(await screen.findByLabelText("Route preview")).toBeOnTheScreen();
    expect(screen.queryByText("Total distance")).toBeNull();
  });
});

describe("OrderDetailScreen: the sections", () => {
  it("shows both stops with address, contact and instructions", async () => {
    await renderDetail({
      ...assignedOrder,
      deliveryWindowStart: "2026-11-27T23:30:00.000Z",
      deliveryWindowEnd: "2026-11-28T00:30:00.000Z",
    });

    expect(await screen.findByText("Pickup · 9:00–10:00 AM")).toBeOnTheScreen();
    expect(screen.getByText("12 Dohertys Rd")).toBeOnTheScreen();
    expect(screen.getByText("Laverton North 3026")).toBeOnTheScreen();
    expect(screen.getByText("Contact: Sam Warehouse")).toBeOnTheScreen();
    expect(screen.getByText("+61 3 9000 0001")).toBeOnTheScreen();
    expect(screen.getByText("Dock 4, ask for Sam.")).toBeOnTheScreen();
    expect(screen.getByText("Delivery · 10:30–11:30 AM")).toBeOnTheScreen();
    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.getByText("Melbourne 3000")).toBeOnTheScreen();
    expect(screen.getByText("Contact: Pat Receiving")).toBeOnTheScreen();
    expect(screen.getByText("Rear loading bay.")).toBeOnTheScreen();
  });

  it("shows volume, items and loose kg tiles, and no pallets, for mixed cargo", async () => {
    await renderDetail({
      ...assignedOrder,
      totalPallets: 0,
      totalSpaces: 0,
      cargoLines: [
        {
          id: "a",
          unit: "CUBIC_METRE",
          quantity: 2.5,
          spaces: null,
          description: null,
        },
        {
          id: "b",
          unit: "ITEM",
          quantity: 12,
          spaces: null,
          description: null,
        },
        { id: "c", unit: "KG", quantity: 400, spaces: null, description: null },
      ],
    });

    expect(await screen.findByText("Volume")).toBeOnTheScreen();
    expect(screen.getByText("2.5 m³")).toBeOnTheScreen();
    expect(screen.getByText("Items")).toBeOnTheScreen();
    expect(screen.getByText("12")).toBeOnTheScreen();
    expect(screen.getByText("Loose cargo")).toBeOnTheScreen();
    expect(screen.getByText("400 kg")).toBeOnTheScreen();
    expect(screen.queryByText("Pallets")).toBeNull();
    expect(screen.queryByText("Spaces")).toBeNull();
  });

  it("shows no price on the order", async () => {
    await renderDetail();

    await screen.findByText("Cargo");
    expect(screen.queryByText(/\$480/)).toBeNull();
    expect(screen.queryByText(/price/i)).toBeNull();
  });

  it("shows the cargo, the tail-lift once, the reference and the earnings", async () => {
    await renderDetail();

    expect(await screen.findByText("Cargo")).toBeOnTheScreen();
    expect(screen.getByText("Pallets")).toBeOnTheScreen();
    expect(screen.getByText("Spaces")).toBeOnTheScreen();
    expect(screen.getByText("3,200 kg")).toBeOnTheScreen();
    expect(screen.getByText("1.8 m")).toBeOnTheScreen();
    expect(screen.getByText("Packaged groceries")).toBeOnTheScreen();
    expect(screen.getAllByText("Tail-lift required")).toHaveLength(1);
    expect(screen.getByText("Ref: PO-7788")).toBeOnTheScreen();
    expect(screen.getByText("Your earnings")).toBeOnTheScreen();
    expect(screen.getByText("$336.00")).toBeOnTheScreen();
  });

  it("leaves out what the order does not have", async () => {
    await renderDetail({ ...minimalOrder, requiresTailLift: false });

    expect(await screen.findByText("Cargo")).toBeOnTheScreen();
    expect(screen.queryByText("Tail-lift required")).toBeNull();
    expect(screen.queryByText(/Ref:/)).toBeNull();
    expect(screen.queryByText("Navigate →")).not.toBeNull();
    expect(screen.queryByText(/^Delivery ·/)).toBeNull();
    expect(screen.getByText("Delivery")).toBeOnTheScreen();
  });

  it("opens the maps app with the pickup as the destination", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderDetail();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Navigate →" }),
    );

    expect(open).toHaveBeenCalledWith(
      "https://www.google.com/maps/dir/?api=1&destination=-37.8,144.78",
    );
  });

  it("opens the dialer with the number of a contact", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderDetail();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Call Sam Warehouse" }),
    );

    expect(open).toHaveBeenCalledWith("tel:+61390000001");
  });
});

describe("OrderDetailScreen: Accept & Start", () => {
  it("accepts, starts the trip and opens the active order", async () => {
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await screen.findByText("Cargo");
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(`/active/${assignedOrder.id}`),
    );
    expect(world.calls).toEqual(["accept", "status:EN_ROUTE_PICKUP"]);
    expect(screen.queryByText("Starts your day")).toBeNull();
  });

  it("says it starts the day and does it first when the driver is off duty", async () => {
    const world = serveAcceptWorld({ day: "off_duty", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);

    expect(await screen.findByText("Starts your day")).toBeOnTheScreen();
    await waitFor(() => expect(acceptButton()).toBeEnabled());
    await fireEvent.press(acceptButton());

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(world.calls).toEqual([
      "start-day",
      "accept",
      "status:EN_ROUTE_PICKUP",
    ]);
  });

  it("keeps the order as it was on an error and retries only the failed step", async () => {
    const world = serveAcceptWorld(
      { day: "off_duty", order: assignedOrder },
      { accept: serverError("Order is no longer assignable") },
    );
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    expect(
      await screen.findByText("Order is no longer assignable"),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText("Assigned order")).toBeOnTheScreen();

    await waitFor(() => expect(acceptButton()).toBeEnabled());
    await fireEvent.press(acceptButton());

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(world.calls).toEqual([
      "start-day",
      "accept",
      "accept",
      "status:EN_ROUTE_PICKUP",
    ]);
  });

  it("calls nothing and says so when there is no network", async () => {
    const world = serveAcceptWorld({ day: "off_duty", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());
    onlineManager.setOnline(false);

    await fireEvent.press(acceptButton());

    expect(
      await screen.findByText(/No connection\. The order was not accepted/),
    ).toBeOnTheScreen();
    expect(world.calls).toEqual([]);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("asks to try again shortly on a 429", async () => {
    serveAcceptWorld(
      { day: "working", order: assignedOrder },
      { accept: new Response(null, { status: 429 }) },
    );
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    expect(
      await screen.findByText("Too many attempts, try again in a moment"),
    ).toBeOnTheScreen();
  });
});

describe("OrderDetailScreen: when it cannot be accepted", () => {
  it("disables Accept & Start while another order is in progress, but not Reject", async () => {
    serveInProgress([enRoutePickupOrder]);
    await renderDetail();

    expect(
      await screen.findByText("Finish your current order first"),
    ).toBeOnTheScreen();
    expect(acceptButton()).toBeDisabled();
    const reject = screen.getByRole("button", { name: "Reject order" });
    expect(reject).toBeEnabled();

    await fireEvent.press(reject);

    expect(mockPush).toHaveBeenCalledWith(`/orders/${assignedOrder.id}/reject`);
  });

  it("disables Accept & Start with the reasons of the rule when it is blocked", async () => {
    serveFatigue({ hoursRemaining: 0 });
    await renderDetail();

    expect(await screen.findByText("Daily limit reached")).toBeOnTheScreen();
    expect(acceptButton()).toBeDisabled();
  });

  it("lists a compliance reason too", async () => {
    server.use(
      http.get(apiUrl("/compliance/documents"), () =>
        HttpResponse.json(
          documentsPage([approvedExpiringIn("doc-pl", "PUBLIC_LIABILITY", -5)]),
        ),
      ),
    );
    await renderDetail();

    expect(
      await screen.findByText("Public Liability expired"),
    ).toBeOnTheScreen();
    expect(acceptButton()).toBeDisabled();
  });

  it("says it is checking while the rule cannot be evaluated", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), async () => {
        await new Promise((resolve) => setTimeout(resolve, CHECK_DELAY_MS));
        return HttpResponse.json(fatigueStatusFixture);
      }),
    );
    await renderDetail();

    expect(
      await screen.findByText("Checking whether you can accept this order..."),
    ).toBeOnTheScreen();
    expect(acceptButton()).toBeDisabled();
    await waitFor(() => expect(acceptButton()).toBeEnabled());
  });

  it("shows an error with a retry when the check cannot load", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderDetail();

    expect(
      await screen.findByText(
        "Could not check whether you can accept this order.",
      ),
    ).toBeOnTheScreen();
    expect(acceptButton()).toBeDisabled();

    serveFatigue();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(acceptButton()).toBeEnabled());
  });
});

describe("OrderDetailScreen: the location permission", () => {
  it("explains it first when the permission is undecided, then asks and goes on", async () => {
    setLocationPermission("undetermined", "undetermined");
    // Lo que haría el sistema: el conductor dice que sí a las dos.
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockImplementationOnce(async () => {
        setLocationPermission("granted");
        return Location.getForegroundPermissionsAsync();
      });
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    expect(
      await screen.findByText(/needs your location while you drive an order/),
    ).toBeOnTheScreen();
    expect(world.calls).toEqual([]);

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
    expect(Location.requestBackgroundPermissionsAsync).toHaveBeenCalled();
    expect(world.calls).toEqual(["accept", "status:EN_ROUTE_PICKUP"]);
  });

  it("accepts once when the button is pressed twice while the permission is read", async () => {
    setLocationPermission("granted");
    let release: () => void = () => undefined;
    jest.mocked(Location.getForegroundPermissionsAsync).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              status: "granted",
            } as Location.LocationPermissionResponse);
        }),
    );
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());
    await fireEvent.press(acceptButton());
    release();

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(world.calls.filter((call) => call === "accept")).toHaveLength(1);
  });

  it("accepts anyway when the permission cannot be read", async () => {
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockRejectedValueOnce(new Error("no location services"));
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(world.calls).toEqual(["accept", "status:EN_ROUTE_PICKUP"]);
  });

  it("accepts anyway when the driver denies the permission", async () => {
    setLocationPermission("undetermined", "undetermined");
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockImplementationOnce(async () => {
        setLocationPermission("denied");
        return Location.getForegroundPermissionsAsync();
      });
    const world = serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());
    await fireEvent.press(
      await screen.findByRole("button", { name: "Continue" }),
    );

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(world.calls).toEqual(["accept", "status:EN_ROUTE_PICKUP"]);
  });

  it("does not explain anything once the permission was decided", async () => {
    setLocationPermission("denied");
    serveAcceptWorld({ day: "working", order: assignedOrder });
    await renderWithQuery(<OrderDetailScreen orderId={assignedOrder.id} />);
    await waitFor(() => expect(acceptButton()).toBeEnabled());

    await fireEvent.press(acceptButton());

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  });
});

describe("OrderDetailScreen: orders that are no longer for this screen", () => {
  it.each([[acceptedOrder], [enRoutePickupOrder]])(
    "sends the driver to the active order when it is %#",
    async (order) => {
      await renderDetail(order);

      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith(`/active/${order.id}`),
      );
      expect(
        screen.queryByRole("button", { name: /Accept & Start/ }),
      ).toBeNull();
    },
  );

  it.each([403, 404])(
    "says the same when the back answers %d",
    async (status) => {
      server.use(
        http.get(apiUrl("/orders/:id"), () =>
          HttpResponse.json({ message: "nope" }, { status }),
        ),
      );
      await renderWithQuery(<OrderDetailScreen orderId="order-9" />);

      expect(
        await screen.findByText("This order is no longer assigned to you"),
      ).toBeOnTheScreen();
    },
  );

  it("shows the common server text with Try again, and asks again on Try again", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<OrderDetailScreen orderId="order-9" />);

    expect(
      await screen.findByText(
        loadErrorMessage("this order", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();

    serveOrder({ ...orderFixture, id: "order-9" });
    await fireEvent.press(screen.getByRole("button", { name: RETRY_LABEL }));

    expect(await screen.findByText("Cargo")).toBeOnTheScreen();
  });

  it("offers Back from the error and goes back", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<OrderDetailScreen orderId="order-9" />);
    await screen.findByTestId("load-error");

    await fireEvent.press(screen.getByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalled();
  });

  it("says there is no signal and loads by itself when it comes back", async () => {
    onlineManager.setOnline(false);
    serveOrder({ ...orderFixture, id: "order-9" });
    await renderWithQuery(<OrderDetailScreen orderId="order-9" />);

    expect(
      await screen.findByText(
        loadErrorMessage("this order", new ApiFailure("offline", undefined)),
      ),
    ).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(true));

    expect(await screen.findByText("Cargo")).toBeOnTheScreen();
  });

  it("offers no Try again when the order is gone (404), only a way back", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ message: "nope" }, { status: 404 }),
      ),
    );
    await renderWithQuery(<OrderDetailScreen orderId="order-9" />);

    await screen.findByText("This order is no longer assigned to you");

    expect(screen.queryByRole("button", { name: RETRY_LABEL })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Back to Home" }),
    ).toBeOnTheScreen();
  });

  it("sends one request when Try again is pressed twice in a row", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<OrderDetailScreen orderId="order-9" />);
    await screen.findByTestId("load-error");

    let calls = 0;
    server.use(
      http.get(apiUrl("/orders/:id"), async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 100));
        return HttpResponse.json({ ...orderFixture, id: "order-9" });
      }),
    );
    const retry = screen.getByRole("button", { name: RETRY_LABEL });
    await fireEvent.press(retry);
    await fireEvent.press(retry);

    expect(await screen.findByText("Cargo")).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it("shows the neutral status label when the contract does not declare the status", async () => {
    await renderDetail({
      ...orderFixture,
      status: "ON_HOLD" as Order["status"],
    });

    expect(await screen.findByText(NEUTRAL_STATUS_LABEL)).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Back to Home" }),
    ).toBeOnTheScreen();
  });
});
