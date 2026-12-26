import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { onlineManager } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { StyleSheet } from "react-native";

import { approvedExpiringIn, documentsPage } from "@/test/compliance-fixtures";
import { FATIGUE_NOW, fatigueStatusFixture } from "@/test/fatigue-fixtures";
import {
  atPickupOrder,
  cancelledOrder,
  enRoutePickupOrder,
  deliveredOrder,
  orderFixture,
  ordersPage,
  yesterdayInProgressOrder,
} from "@/test/order-fixtures";
import { renderedTexts } from "@/test/tree-order";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { enqueue, useQueueStore } from "@/offline/queue-store";
import { rejectedDraft, seedDrafts } from "@/test/incident-draft-fixtures";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { fontSize } from "@/theme/tokens";
import { ApiFailure } from "@/api/api-failure";
import {
  loadErrorMessage,
  loadingLabel,
  RETRY_LABEL,
} from "@/ui/states/messages";

import { NEUTRAL_STATUS_LABEL } from "./order-status-label";

import { HomeScreen } from "./home-screen";
import type { Order } from "./types";

const mockFocusCallbacks: (() => void)[] = [];
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: {
      push: (...args: unknown[]) => mockPush(...args),
      navigate: (...args: unknown[]) => mockNavigate(...args),
    },
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void) => {
      mockFocusCallbacks.push(callback);
      useEffect(() => {
        callback();
      }, [callback]);
    },
  };
});

const HOUR_MS = 3_600_000;
// Lo bastante largo para ver el estado de espera.
const START_DELAY_MS = 200;
const START = Date.parse(orderFixture.pickupWindowStart);

function order(id: string, hours: number, overrides: Partial<Order>): Order {
  return {
    ...orderFixture,
    id,
    orderNumber: `TC-${id}`,
    pickupWindowStart: new Date(START + hours * HOUR_MS).toISOString(),
    pickupWindowEnd: new Date(START + (hours + 1) * HOUR_MS).toISOString(),
    ...overrides,
  };
}

const threeOrders = [
  order("o1", 0, {
    totalPallets: 6,
    cargoLines: [
      { id: "l1", unit: "PALLET", quantity: 6, spaces: 6, description: null },
      {
        id: "l2",
        unit: "CUBIC_METRE",
        quantity: 2.5,
        spaces: null,
        description: null,
      },
    ],
    totalWeightKg: 2400,
    pickupSuburb: "Laverton North",
    pickupAddress: "42 Boundary Rd",
    deliverySuburb: "Mulgrave",
    deliveryAddress: "Woolworths DC",
  }),
  order("o2", 3, { pickupSuburb: "Truganina" }),
  order("o3", 6, { pickupSuburb: "Footscray" }),
];

function serveOrders(today: Order[], inProgress: Order[] = []): void {
  server.use(
    http.get(apiUrl("/orders"), ({ request }) => {
      const isInProgress =
        new URL(request.url).searchParams.get("status") === "in_progress";
      return HttpResponse.json(ordersPage(isInProgress ? inProgress : today));
    }),
  );
}

function serveDay(state: "off_duty" | "working"): void {
  server.use(
    http.get(apiUrl("/fatigue/status"), () =>
      HttpResponse.json({ ...fatigueStatusFixture, state }),
    ),
  );
}

function serveStartDay(): { calls: () => number } {
  let calls = 0;
  server.use(
    http.post(apiUrl("/fatigue/start-day"), async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, START_DELAY_MS));
      return HttpResponse.json({ ...fatigueStatusFixture, state: "working" });
    }),
  );
  return { calls: () => calls };
}

beforeEach(() => {
  mockFocusCallbacks.length = 0;
  mockPush.mockClear();
  mockNavigate.mockClear();
  jest.useFakeTimers({
    advanceTimers: true,
    now: FATIGUE_NOW,
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});

afterEach(() => {
  jest.useRealTimers();
  onlineManager.setOnline(true);
});

describe("HomeScreen: the day card", () => {
  it("shows the date, Your day and the ready to start card", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText("Ready to start")).toBeOnTheScreen();
    expect(screen.getByText("Friday, 27 November")).toBeOnTheScreen();
    expect(screen.getByText("Your day")).toBeOnTheScreen();
    expect(screen.getByText("3 orders today")).toBeOnTheScreen();
    expect(
      screen.getByText("First pickup at 9:00 AM in Laverton North"),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Start Day" })).toBeOnTheScreen();
  });

  it("starts the day, shows it is working and drops Ready to start", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    const startDay = serveStartDay();
    await renderWithQuery(<HomeScreen />);
    await screen.findByText("Ready to start");

    await fireEvent.press(screen.getByRole("button", { name: "Start Day" }));

    expect(
      await screen.findByRole("button", { name: "Saving..." }),
    ).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText("Ready to start")).not.toBeOnTheScreen(),
    );
    expect(startDay.calls()).toBe(1);
    expect(screen.queryByRole("button", { name: "Start Day" })).toBeNull();
  });

  it("explains a failed start, offers Try again and keeps the day unstarted", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    server.use(
      http.post(apiUrl("/fatigue/start-day"), () =>
        HttpResponse.json(
          { statusCode: 500, message: "Boom", error: "Internal Server Error" },
          { status: 500 },
        ),
      ),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByText("Ready to start");

    await fireEvent.press(screen.getByRole("button", { name: "Start Day" }));

    expect(
      await screen.findByText(/Could not start your day/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Ready to start")).toBeOnTheScreen();

    const startDay = serveStartDay();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.queryByText("Ready to start")).not.toBeOnTheScreen(),
    );
    expect(startDay.calls()).toBe(1);
  });

  it("says so when the start fails without a connection", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    server.use(
      http.post(apiUrl("/fatigue/start-day"), () => HttpResponse.error()),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByText("Ready to start");

    await fireEvent.press(screen.getByRole("button", { name: "Start Day" }));

    expect(
      await screen.findByText(/Could not start your day/),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  });

  it("announces the card state in a live region", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);
    await screen.findByText("Ready to start");

    expect(screen.getByTestId("day-card").props.accessibilityLiveRegion).toBe(
      "polite",
    );
  });

  it("shows the in-progress order with its status and opens the active order", async () => {
    serveDay("working");
    serveOrders([atPickupOrder, threeOrders[1] as Order]);
    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId("day-card");
    expect(within(card).getByText(atPickupOrder.orderNumber)).toBeOnTheScreen();
    expect(within(card).getByText("At pickup")).toBeOnTheScreen();

    await fireEvent.press(
      within(card).getByRole("button", { name: "Continue order" }),
    );

    expect(mockPush).toHaveBeenCalledWith(`/active/${atPickupOrder.id}`);
  });

  it("puts the order in progress before Start Day when the day has not started", async () => {
    serveDay("off_duty");
    serveOrders([atPickupOrder, threeOrders[1] as Order]);
    await renderWithQuery(<HomeScreen />);

    const card = within(await screen.findByTestId("day-card"));

    expect(card.getByText(atPickupOrder.orderNumber)).toBeOnTheScreen();
    expect(
      card.getByRole("button", { name: "Continue order" }),
    ).toBeOnTheScreen();
    expect(card.queryByRole("button", { name: "Start Day" })).toBeNull();
    expect(screen.queryByText("Ready to start")).toBeNull();
  });

  it("warns apart that the day has not started and lets the driver start it", async () => {
    serveDay("off_duty");
    serveOrders([atPickupOrder]);
    const startDay = serveStartDay();
    await renderWithQuery(<HomeScreen />);
    const notice = within(await screen.findByTestId("day-not-started-notice"));
    expect(
      notice.getByText("Your fatigue day has not started."),
    ).toBeOnTheScreen();
    serveDay("working");

    await fireEvent.press(notice.getByRole("button", { name: "Start Day" }));

    await waitFor(() =>
      expect(screen.queryByTestId("day-not-started-notice")).toBeNull(),
    );
    expect(startDay.calls()).toBe(1);
    expect(
      screen.getByRole("button", { name: "Continue order" }),
    ).toBeOnTheScreen();
  });

  it("explains a failed start from the notice and keeps the order open to continue", async () => {
    serveDay("off_duty");
    serveOrders([atPickupOrder]);
    server.use(
      http.post(apiUrl("/fatigue/start-day"), () => HttpResponse.error()),
    );
    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Start Day" }),
    );

    expect(
      await screen.findByText("Could not start your day. No connection."),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Continue order" }),
    ).toBeEnabled();
  });

  it("has no day notice when the day has started", async () => {
    serveDay("working");
    serveOrders([atPickupOrder]);
    await renderWithQuery(<HomeScreen />);

    await screen.findByRole("button", { name: "Continue order" });

    expect(screen.queryByTestId("day-not-started-notice")).toBeNull();
  });

  it("shows the next order and opens its detail", async () => {
    serveDay("working");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId("day-card");
    expect(within(card).getByText("TC-o1")).toBeOnTheScreen();

    await fireEvent.press(
      within(card).getByRole("button", { name: "View order" }),
    );

    expect(mockPush).toHaveBeenCalledWith("/orders/o1");
  });

  it("offers Start Day with no orders today, without asking to confirm", async () => {
    serveDay("off_duty");
    serveOrders([]);
    const startDay = serveStartDay();
    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText("No orders today")).toBeOnTheScreen();
    expect(screen.getByText("Ready to start")).toBeOnTheScreen();
    expect(screen.getByText("No orders for today yet.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Start Day" }));

    await waitFor(() => expect(startDay.calls()).toBe(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("has no Start Day when the day started and there are no orders", async () => {
    serveDay("working");
    serveOrders([]);
    await renderWithQuery(<HomeScreen />);

    expect(
      await screen.findByText("No orders assigned right now."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Start Day" })).toBeNull();
    expect(screen.queryByText("No orders for today yet.")).toBeNull();
  });
});

describe("HomeScreen: empty list", () => {
  it("offers Refresh, which asks for the orders again", async () => {
    serveDay("off_duty");
    let calls = 0;
    server.use(
      http.get(apiUrl("/orders"), () => {
        calls += 1;
        return HttpResponse.json(ordersPage([]));
      }),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByText("No orders for today yet.");
    const before = calls;

    await fireEvent.press(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(calls).toBeGreaterThan(before));
  });
});

describe("HomeScreen: today's orders", () => {
  it("lists each order with its number, time, stops, pallets and weight", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId("order-card-o1");
    expect(within(card).getByText("TC-o1")).toBeOnTheScreen();
    expect(within(card).getByText("9:00 AM")).toBeOnTheScreen();
    expect(within(card).getByText("Laverton North")).toBeOnTheScreen();
    expect(within(card).getByText("42 Boundary Rd")).toBeOnTheScreen();
    expect(within(card).getByText("Mulgrave")).toBeOnTheScreen();
    expect(within(card).getByText("Woolworths DC")).toBeOnTheScreen();
    expect(within(card).getByText("6 pallets, 2.5 m³")).toBeOnTheScreen();
    expect(within(card).getByText("2,400 kg")).toBeOnTheScreen();
    expect(within(card).getByText("View →")).toBeOnTheScreen();
  });

  it.each([
    ["done", deliveredOrder],
    ["gone", cancelledOrder],
  ])(
    "opens the read-only detail when the %s order is tapped",
    async (id, base) => {
      serveDay("working");
      serveOrders([{ ...base, id }]);
      await renderWithQuery(<HomeScreen />);

      await fireEvent.press(await screen.findByTestId(`order-card-${id}`));

      expect(mockPush).toHaveBeenCalledWith(`/orders/${id}`);
    },
  );

  it("sorts by pickup start and tags Next up, Scheduled, Delivered and Cancelled", async () => {
    serveDay("working");
    serveOrders([
      order("late", 8, {}),
      { ...deliveredOrder, id: "done", orderNumber: "TC-done" },
      order("first", 2, {}),
      { ...cancelledOrder, id: "gone", orderNumber: "TC-gone" },
      order("second", 4, {}),
    ]);
    await renderWithQuery(<HomeScreen />);

    await screen.findByTestId("order-card-first");
    const ids = screen
      .getAllByTestId(/^order-card-/)
      .map((card) => card.props.testID);
    expect(ids).toEqual([
      "order-card-done",
      "order-card-gone",
      "order-card-first",
      "order-card-second",
      "order-card-late",
    ]);
    expect(
      within(screen.getByTestId("order-card-first")).getByText("Next up"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("order-card-second")).getByText("Scheduled"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("order-card-done")).getByText("Delivered"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("order-card-gone")).getByText("Cancelled"),
    ).toBeOnTheScreen();
  });

  it("includes an in-progress order from yesterday", async () => {
    serveDay("working");
    serveOrders([threeOrders[0] as Order], [yesterdayInProgressOrder]);
    await renderWithQuery(<HomeScreen />);

    expect(
      await screen.findByTestId(`order-card-${yesterdayInProgressOrder.id}`),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("order-card-o1")).toBeOnTheScreen();
  });

  it("opens the detail of an assigned order and the active screen of one in progress", async () => {
    serveDay("working");
    serveOrders([threeOrders[0] as Order, atPickupOrder]);
    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(await screen.findByTestId("order-card-o1"));
    expect(mockPush).toHaveBeenLastCalledWith("/orders/o1");

    await fireEvent.press(screen.getByTestId(`order-card-${atPickupOrder.id}`));
    expect(mockPush).toHaveBeenLastCalledWith(`/active/${atPickupOrder.id}`);
  });

  it("makes each card a readable button of at least 60 points", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId("order-card-o1");
    expect(card.props.accessibilityRole).toBe("button");
    expect(card.props.accessibilityLabel).toContain("TC-o1");
    expect(card.props.accessibilityLabel).toContain("Laverton North");
    expect(
      StyleSheet.flatten(card.props.style)?.minHeight,
    ).toBeGreaterThanOrEqual(60);
  });

  it("draws no text under the body size", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("order-card-o1");

    const sizes = screen
      .getAllByText(/.+/)
      .map((text) => StyleSheet.flatten(text.props.style)?.fontSize);
    for (const size of sizes) {
      expect(size).toBeGreaterThanOrEqual(fontSize.body);
    }
  });
});

describe("HomeScreen: loading, errors and refresh", () => {
  it("shows a skeleton announced as a load while the data has not arrived", async () => {
    server.use(
      http.get(apiUrl("/orders"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        return HttpResponse.json(ordersPage([]));
      }),
    );

    await renderWithQuery(<HomeScreen />);

    expect(
      screen.getByRole("progressbar", { name: loadingLabel("your orders") }),
    ).toBeOnTheScreen();
  });

  it("says there is no signal on the first load and loads by itself when it comes back", async () => {
    onlineManager.setOnline(false);
    serveDay("working");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);

    expect(
      await screen.findByText(
        loadErrorMessage("your orders", new ApiFailure("offline", undefined)),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Your day")).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(true));

    expect(await screen.findByTestId("order-card-o1")).toBeOnTheScreen();
    expect(screen.queryByTestId("load-error")).toBeNull();
  });

  it.each([
    {
      name: "the server fails",
      respond: () => HttpResponse.json({ message: "x" }, { status: 500 }),
      failure: new ApiFailure("server", 500),
    },
    {
      name: "the network drops",
      respond: () => HttpResponse.error(),
      failure: new ApiFailure("offline", undefined),
    },
  ])(
    "shows the common text with Try again when $name",
    async ({ respond, failure }) => {
      server.use(http.get(apiUrl("/orders"), respond));
      await renderWithQuery(<HomeScreen />);

      expect(
        await screen.findByText(loadErrorMessage("your orders", failure)),
      ).toBeOnTheScreen();
      expect(screen.getByText("Your day")).toBeOnTheScreen();

      serveOrders(threeOrders);
      await fireEvent.press(screen.getByRole("button", { name: RETRY_LABEL }));

      expect(await screen.findByTestId("order-card-o1")).toBeOnTheScreen();
    },
  );

  it("sends one request when Try again is pressed twice in a row", async () => {
    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("load-error");

    let calls = 0;
    server.use(
      http.get(apiUrl("/orders"), async ({ request }) => {
        const isInProgress =
          new URL(request.url).searchParams.get("status") === "in_progress";
        if (!isInProgress) calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 100));
        return HttpResponse.json(ordersPage(threeOrders));
      }),
    );
    const retry = screen.getByRole("button", { name: RETRY_LABEL });
    await fireEvent.press(retry);
    await fireEvent.press(retry);

    expect(await screen.findByTestId("order-card-o1")).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it("keeps the orders on the screen when a reload fails", async () => {
    serveDay("working");
    serveOrders(threeOrders);
    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("order-card-o1");

    server.use(
      http.get(apiUrl("/orders"), () =>
        HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );
    const { refreshControl } = screen.getByTestId("home-list").props;
    await act(async () => {
      await refreshControl.props.onRefresh();
    });

    expect(screen.getByTestId("order-card-o1")).toBeOnTheScreen();
    expect(screen.queryByTestId("load-error")).toBeNull();
  });

  it("shows the status of the contract as a neutral label when the back sends an unknown one", async () => {
    serveDay("working");
    serveOrders([order("o9", 0, { status: "ON_HOLD" as Order["status"] })]);

    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId("order-card-o9");
    expect(within(card).getByText(NEUTRAL_STATUS_LABEL)).toBeOnTheScreen();
    expect(within(card).queryByText("Next up")).toBeNull();
  });

  it("refreshes the orders and the day state when the tab gets focus again", async () => {
    let orderCalls = 0;
    let statusCalls = 0;
    server.use(
      http.get(apiUrl("/orders"), () => {
        orderCalls += 1;
        return HttpResponse.json(ordersPage(threeOrders));
      }),
      http.get(apiUrl("/fatigue/status"), () => {
        statusCalls += 1;
        return HttpResponse.json(fatigueStatusFixture);
      }),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("order-card-o1");
    // La primera vez que la pestaña toma el foco no repite lo que ya cargó.
    expect(orderCalls).toBe(2);
    expect(statusCalls).toBe(1);

    const refocus = mockFocusCallbacks[mockFocusCallbacks.length - 1];
    await act(async () => {
      refocus?.();
    });

    await waitFor(() => expect(orderCalls).toBe(4));
    expect(statusCalls).toBe(2);
  });

  it("refreshes the orders and the day state when pulling the list", async () => {
    let calls = 0;
    server.use(
      http.get(apiUrl("/orders"), () => {
        calls += 1;
        return HttpResponse.json(ordersPage(threeOrders));
      }),
    );
    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("order-card-o1");
    const before = calls;

    const { refreshControl } = screen.getByTestId("home-list").props;
    await act(async () => {
      await refreshControl.props.onRefresh();
    });

    expect(calls).toBeGreaterThan(before);
  });
});

describe("HomeScreen: what stays in place", () => {
  it("keeps the header and the compliance banner", async () => {
    serveDay("off_duty");
    serveOrders(threeOrders);
    server.use(
      http.get(apiUrl("/compliance/documents"), () =>
        HttpResponse.json(
          documentsPage([approvedExpiringIn("a", "PUBLIC_LIABILITY", 5)]),
        ),
      ),
    );
    await renderWithQuery(<HomeScreen />);

    expect(screen.getByRole("header", { name: "Home" })).toBeOnTheScreen();
    expect(await screen.findByTestId("compliance-banner")).toBeOnTheScreen();
  });
});

describe("HomeScreen: changes waiting to sync", () => {
  it("shows the local status and Pending sync on the card of the order", async () => {
    serveDay("working");
    serveOrders([enRoutePickupOrder]);
    enqueue(
      {
        kind: "order-status",
        orderId: enRoutePickupOrder.id,
        status: "AT_PICKUP",
      },
      driverAccountFixture.id,
    );

    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId(
      `order-card-${enRoutePickupOrder.id}`,
    );
    expect(await within(card).findByText("At pickup")).toBeOnTheScreen();
    expect(within(card).getByText("Pending sync")).toBeOnTheScreen();
    expect(card.props.accessibilityLabel).toMatch(/At pickup, Pending sync/);
  });

  it("shows no mark on the orders without pending changes", async () => {
    serveDay("working");
    serveOrders([atPickupOrder]);

    await renderWithQuery(<HomeScreen />);

    await screen.findByTestId(`order-card-${atPickupOrder.id}`);
    expect(screen.queryByText("Pending sync")).toBeNull();
  });

  it("ignores the changes another driver left on the phone", async () => {
    serveDay("working");
    serveOrders([enRoutePickupOrder]);
    enqueue(
      {
        kind: "order-status",
        orderId: enRoutePickupOrder.id,
        status: "AT_PICKUP",
      },
      "another-driver",
    );

    await renderWithQuery(<HomeScreen />);

    const card = await screen.findByTestId(
      `order-card-${enRoutePickupOrder.id}`,
    );
    expect(within(card).getByText("En route to pickup")).toBeOnTheScreen();
    expect(screen.queryByText("Pending sync")).toBeNull();
  });
});

describe("HomeScreen: the Past orders link", () => {
  it("opens the past orders list from below today's orders", async () => {
    serveDay("working");
    serveOrders(threeOrders);

    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId("order-card-o1");
    await fireEvent.press(screen.getByRole("button", { name: "Past orders" }));

    expect(mockPush).toHaveBeenCalledWith("/orders/past");
  });

  it("is there when today has no orders", async () => {
    serveDay("working");
    serveOrders([]);

    await renderWithQuery(<HomeScreen />);

    expect(
      await screen.findByRole("button", { name: "Past orders" }),
    ).toBeOnTheScreen();
  });
});

describe("HomeScreen: the Report incident button", () => {
  it("opens the report form without an order in progress", async () => {
    serveDay("working");
    serveOrders([]);

    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Report incident" }),
    );

    expect(mockPush).toHaveBeenCalledWith("/incidents/new");
  });

  it("opens the report form with an order in progress too", async () => {
    serveDay("working");
    serveOrders([enRoutePickupOrder], [enRoutePickupOrder]);

    await renderWithQuery(<HomeScreen />);
    await screen.findByTestId(`order-card-${enRoutePickupOrder.id}`);
    await fireEvent.press(
      screen.getByRole("button", { name: "Report incident" }),
    );

    expect(mockPush).toHaveBeenCalledWith("/incidents/new");
  });

  it("has a 60 point touch target", async () => {
    serveDay("working");
    serveOrders([]);

    await renderWithQuery(<HomeScreen />);

    const reportButton = await screen.findByRole("button", {
      name: "Report incident",
    });
    expect(StyleSheet.flatten(reportButton.props.style).minHeight).toBe(60);
  });
});

describe("HomeScreen: notices of a rejected report", () => {
  beforeEach(() => {
    useQueueStore.setState({ actions: [], notices: [] });
    seedDrafts(rejectedDraft("r1", 15));
  });

  it("shows the incident notice above Report incident and never an order notice", async () => {
    serveDay("working");
    serveOrders([enRoutePickupOrder]);
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "r1",
      message: "Your report was not accepted: bad order.",
    });
    useQueueStore.getState().addNotice({
      subject: "order",
      orderId: enRoutePickupOrder.id,
      orderNumber: "TC-1",
      message: "The back refused the step.",
    });

    await renderWithQuery(<HomeScreen />);

    const notice = await screen.findByText(
      "Your report was not accepted: bad order.",
    );
    const report = screen.getByRole("button", { name: "Report incident" });
    const texts = renderedTexts();
    expect(
      texts.findIndex((text) => text.startsWith("Your report was not")),
    ).toBeLessThan(texts.indexOf("Report incident"));
    expect(notice).toBeOnTheScreen();
    expect(report).toBeOnTheScreen();
    expect(
      screen.queryByText("The back refused the step."),
    ).not.toBeOnTheScreen();
  });

  it("opens the draft from Open report", async () => {
    serveDay("working");
    serveOrders([enRoutePickupOrder]);
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "r1",
      message: "Your report was not accepted: bad order.",
    });

    await renderWithQuery(<HomeScreen />);
    fireEvent.press(await screen.findByRole("button", { name: "Open report" }));

    expect(mockPush).toHaveBeenCalledWith("/incidents/new?draft=r1");
  });
});
