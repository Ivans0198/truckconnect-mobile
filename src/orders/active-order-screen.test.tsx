import { onlineManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { fatigueStatusFixture } from "@/test/fatigue-fixtures";
import {
  acceptedOrder,
  assignedOrder,
  atDeliveryOrder,
  atPickupOrder,
  cancelledOrder,
  deliveredOrder,
  enRoutePickupOrder,
  etaFixture,
  inTransitOrder,
  loadingOrder,
  minimalOrder,
  orderEvent,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { ActiveOrderScreen } from "./active-order-screen";
import * as links from "./open-links";
import type { Eta, Order } from "./types";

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

// 12:35 PM en Melbourne.
const NOW = new Date("2026-11-27T01:35:00.000Z");
const CANCELLED_NOTICE_MS = 3000;

function serveOrder(order: Order): void {
  server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)));
}

function serveEta(eta: Eta | null): void {
  server.use(
    http.get(apiUrl("/tracking/order/:id/eta"), () => HttpResponse.json(eta)),
  );
}

async function renderActive(
  order: Order,
  eta: Eta | null = null,
): Promise<void> {
  serveOrder(order);
  serveEta(eta);
  await renderWithQuery(<ActiveOrderScreen orderId={order.id} />);
}

const nextButton = (name: string | RegExp) =>
  screen.findByRole("button", { name });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    advanceTimers: true,
    now: NOW,
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe("ActiveOrderScreen: the status card and the next step", () => {
  it("shows Active order, the number, the status, the destination and the first next step", async () => {
    await renderActive(enRoutePickupOrder);

    expect(await screen.findByText("Active order")).toBeOnTheScreen();
    expect(screen.getByText("TC-1001")).toBeOnTheScreen();
    expect(screen.getByText("En route to pickup")).toBeOnTheScreen();
    expect(screen.getByText("to 12 Dohertys Rd")).toBeOnTheScreen();
    expect(await nextButton(/Arrived at Pickup/)).toBeOnTheScreen();
  });

  it.each([
    [acceptedOrder, "Start trip to pickup"],
    [enRoutePickupOrder, "Arrived at Pickup"],
    [atPickupOrder, "Start Loading"],
    [loadingOrder, "Depart to Delivery"],
    [inTransitOrder, "Arrived at Delivery"],
  ])("offers %s the step %s", async (order, label) => {
    await renderActive(order);

    expect(await nextButton(label)).toBeOnTheScreen();
  });

  it("makes the next step button green and at least 60 tall", async () => {
    await renderActive(enRoutePickupOrder);

    const button = await nextButton(/Arrived at Pickup/);

    expect(button).toHaveStyle({ minHeight: 60 });
    expect(button).toHaveStyle({ backgroundColor: "#047857" });
  });

  it("advances the order exactly one step when the button is tapped", async () => {
    const sent: string[] = [];
    let current: Order = enRoutePickupOrder;
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        const body = (await request.json()) as { status: Order["status"] };
        sent.push(body.status);
        current = { ...current, status: body.status };
        return HttpResponse.json(current);
      }),
    );
    serveEta(null);
    await renderWithQuery(<ActiveOrderScreen orderId={current.id} />);

    await fireEvent.press(await nextButton(/Arrived at Pickup/));
    expect(await nextButton("Start Loading")).toBeOnTheScreen();
    await fireEvent.press(await nextButton("Start Loading"));
    expect(await nextButton("Depart to Delivery")).toBeOnTheScreen();

    expect(sent).toEqual(["AT_PICKUP", "LOADING"]);
  });

  it("shows the button working and sends no second change on another tap", async () => {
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
    await renderActive(enRoutePickupOrder);
    const button = await nextButton(/Arrived at Pickup/);

    await fireEvent.press(button);
    expect(await screen.findByText("Updating...")).toBeOnTheScreen();
    await fireEvent.press(button);
    await act(async () => release());

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
  });

  it("goes to the proof of delivery from Complete delivery", async () => {
    await renderActive(atDeliveryOrder);

    await fireEvent.press(await nextButton("Complete delivery"));

    expect(mockPush).toHaveBeenCalledWith(`/orders/${atDeliveryOrder.id}/pod`);
  });
});

describe("ActiveOrderScreen: the status card ETA", () => {
  it("shows the minutes, the km left and the Melbourne arrival time", async () => {
    await renderActive(inTransitOrder, etaFixture);

    expect(await screen.findByText("18 min")).toBeOnTheScreen();
    expect(screen.getByText("9.2 km left")).toBeOnTheScreen();
    expect(screen.getByText("ETA 12:53 PM")).toBeOnTheScreen();
  });

  it("announces the card as a live region", async () => {
    await renderActive(inTransitOrder, etaFixture);

    const card = await screen.findByTestId("trip-status-card");

    expect(card.props.accessibilityLiveRegion).toBe("polite");
  });

  it("shows only the status and the destination without an ETA", async () => {
    await renderActive(inTransitOrder, null);

    expect(await screen.findByText("In transit")).toBeOnTheScreen();
    expect(screen.getByText("to 88 Swanston St")).toBeOnTheScreen();
    expect(screen.queryByText(/km left/)).toBeNull();
    expect(screen.queryByText(/ETA/)).toBeNull();
  });

  it("does not ask for an ETA while the driver is at the stop", async () => {
    let asked = false;
    server.use(
      http.get(apiUrl("/tracking/order/:id/eta"), () => {
        asked = true;
        return HttpResponse.json(etaFixture);
      }),
    );
    serveOrder(atPickupOrder);
    await renderWithQuery(<ActiveOrderScreen orderId={atPickupOrder.id} />);

    await screen.findByText("At pickup");

    expect(asked).toBe(false);
  });
});

describe("ActiveOrderScreen: the stop", () => {
  it.each([[enRoutePickupOrder], [atPickupOrder], [loadingOrder]])(
    "shows the pickup with Navigate to pickup when %#",
    async (order) => {
      await renderActive(order);

      expect(await screen.findByText("Pick up at")).toBeOnTheScreen();
      expect(screen.getByText("12 Dohertys Rd")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Navigate to pickup" }),
      ).toBeOnTheScreen();
    },
  );

  it.each([[inTransitOrder], [atDeliveryOrder]])(
    "shows the delivery with Navigate to delivery when %#",
    async (order) => {
      await renderActive(order);

      expect(await screen.findByText("Drop off at")).toBeOnTheScreen();
      expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Navigate to delivery" }),
      ).toBeOnTheScreen();
    },
  );

  it("opens the navigation to the stop coordinates", async () => {
    const open = jest.spyOn(links, "openNavigation").mockResolvedValue(true);
    await renderActive(inTransitOrder);

    await userEvent.press(
      await screen.findByRole("button", { name: "Navigate to delivery" }),
    );

    expect(open).toHaveBeenCalledWith({ lat: -37.81, lng: 144.96 });
  });

  it("shows the address, the suburb, the postcode, the contact, the window, the instructions and the tail-lift note", async () => {
    await renderActive(inTransitOrder);

    expect(await screen.findByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.getByText("Melbourne 3000")).toBeOnTheScreen();
    expect(screen.getByText("Contact")).toBeOnTheScreen();
    expect(screen.getByText("Pat Receiving")).toBeOnTheScreen();
    expect(screen.getByText("Window")).toBeOnTheScreen();
    expect(screen.getByText("Note:")).toBeOnTheScreen();
    expect(screen.getByText("12:00–2:00 PM")).toBeOnTheScreen();
    expect(screen.getByText("Rear loading bay.")).toBeOnTheScreen();
    expect(screen.getByText("Tail-lift required")).toBeOnTheScreen();
  });

  it("leaves out the tail-lift note when the order does not need it", async () => {
    await renderActive({ ...inTransitOrder, requiresTailLift: false });

    await screen.findByText("88 Swanston St");

    expect(screen.queryByText("Tail-lift required")).toBeNull();
  });

  it("opens the dialer from Call site contact", async () => {
    const call = jest.spyOn(links, "callContact").mockResolvedValue(true);
    await renderActive(inTransitOrder);

    await userEvent.press(
      await screen.findByRole("button", { name: "Call site contact" }),
    );

    expect(call).toHaveBeenCalledWith("+61390000002");
  });

  it("has no Call site contact button when the stop has no phone", async () => {
    await renderActive({ ...minimalOrder, status: "IN_TRANSIT" });

    await screen.findByText("88 Swanston St");

    expect(
      screen.queryByRole("button", { name: "Call site contact" }),
    ).toBeNull();
  });
});

describe("ActiveOrderScreen: Today's progress", () => {
  const withHistory: Order = {
    ...inTransitOrder,
    events: [
      orderEvent("ASSIGNED", "ACCEPTED", "2026-11-26T22:30:00.000Z"),
      orderEvent("ACCEPTED", "EN_ROUTE_PICKUP", "2026-11-26T22:45:00.000Z"),
      orderEvent("EN_ROUTE_PICKUP", "AT_PICKUP", "2026-11-26T23:15:00.000Z"),
      orderEvent("AT_PICKUP", "LOADING", "2026-11-26T23:20:00.000Z"),
      orderEvent("LOADING", "IN_TRANSIT", "2026-11-27T00:10:00.000Z"),
    ],
  };

  it("lists the steps done with their Melbourne time", async () => {
    await renderActive(withHistory);

    expect(await screen.findByText("Today's progress")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Accepted order, done at 9:30 AM"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Left for pickup, done at 9:45 AM"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Reached pickup, done at 10:15 AM"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Loading cargo, done at 10:20 AM"),
    ).toBeOnTheScreen();
  });

  it("highlights the current step and lists what is left up to Complete delivery", async () => {
    await renderActive(withHistory);

    expect(
      await screen.findByLabelText(
        "Left for delivery, current step, since 11:10 AM",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Reached delivery, to do")).toBeOnTheScreen();
    expect(screen.getByLabelText("Complete delivery, to do")).toBeOnTheScreen();
  });

  it("shows every step as to do without history, but the current one", async () => {
    await renderActive({ ...enRoutePickupOrder, events: [] });

    expect(
      await screen.findByLabelText("Left for pickup, current step"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Reached pickup, to do")).toBeOnTheScreen();
  });

  it("marks everything before Complete delivery as done at AT_DELIVERY", async () => {
    await renderActive({
      ...atDeliveryOrder,
      events: [
        orderEvent("IN_TRANSIT", "AT_DELIVERY", "2026-11-27T01:00:00.000Z"),
      ],
    });

    expect(
      await screen.findByLabelText(
        "Reached delivery, current step, since 12:00 PM",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Complete delivery, to do")).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: fatigue", () => {
  it("shows the hours worked out of 12, the time since the last break and the next break", async () => {
    await renderActive(inTransitOrder);

    expect(await screen.findByText("Fatigue status")).toBeOnTheScreen();
    expect(await screen.findByText("5h 30m of 12h")).toBeOnTheScreen();
    expect(screen.getByText("5 min ago")).toBeOnTheScreen();
    expect(screen.getByText("2h 12m to next break")).toBeOnTheScreen();
  });

  it("says the break is due once the time has passed", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({
          ...fatigueStatusFixture,
          nextBreakDueAt: "2026-11-27T01:00:00.000Z",
        }),
      ),
    );
    await renderActive(inTransitOrder);

    expect(await screen.findByText("Break due now")).toBeOnTheScreen();
  });

  it("colors the hours with the traffic light of the fatigue screen and says it in text", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({ ...fatigueStatusFixture, hoursWorked: 11.5 }),
      ),
    );
    await renderActive(inTransitOrder);

    const hours = await screen.findByText("11h 30m of 12h");

    expect(hours).toHaveStyle({ color: "#B91C1C" });
    expect(screen.getByText("Near the daily limit")).toBeOnTheScreen();
  });

  it("offers Try again when the fatigue status fails and keeps the rest of the screen", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderActive(inTransitOrder);

    expect(await screen.findByText("Fatigue status")).toBeOnTheScreen();
    expect(
      await screen.findByText(/Could not load your hours/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Today's progress")).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: when the back rejects a change", () => {
  // El back rechaza el cambio y, en el mismo momento, la orden ya está en otro
  // estado: el siguiente GET devuelve el estado real.
  function serveRejection(message: string, actual: Order): void {
    let current: Order = enRoutePickupOrder;
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
      http.post(apiUrl("/orders/:id/status"), () => {
        current = actual;
        return HttpResponse.json({ statusCode: 400, message }, { status: 400 });
      }),
    );
    serveEta(null);
  }

  it("tells the driver what happened and shows the real status", async () => {
    serveRejection("Order is already at pickup", {
      ...enRoutePickupOrder,
      status: "AT_PICKUP",
    });
    await renderWithQuery(<ActiveOrderScreen orderId="order-1" />);

    await fireEvent.press(await nextButton(/Arrived at Pickup/));

    expect(
      await screen.findByText("Order is already at pickup"),
    ).toBeOnTheScreen();
    expect(await nextButton("Start Loading")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("goes back to Home when the order was cancelled", async () => {
    serveRejection("Order is cancelled", cancelledOrder);
    await renderWithQuery(<ActiveOrderScreen orderId="order-1" />);

    await fireEvent.press(await nextButton(/Arrived at Pickup/));

    expect(
      await screen.findByText(/This order was cancelled/),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(CANCELLED_NOTICE_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("says there is no connection and keeps the button usable", async () => {
    await renderActive(enRoutePickupOrder);
    const button = await nextButton(/Arrived at Pickup/);
    onlineManager.setOnline(false);

    await fireEvent.press(button);

    expect(await screen.findByText(/No connection/)).toBeOnTheScreen();
    expect(await nextButton(/Arrived at Pickup/)).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: other order states", () => {
  it("takes an ASSIGNED order to its detail", async () => {
    await renderActive(assignedOrder);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(`/orders/${assignedOrder.id}`),
    );
  });

  it("sends a cancelled order back to Home", async () => {
    await renderActive(cancelledOrder);

    expect(
      await screen.findByText(/This order was cancelled/),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(CANCELLED_NOTICE_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("says a delivered order is done and offers Home", async () => {
    await renderActive(deliveredOrder);

    expect(
      await screen.findByText("This order was delivered"),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Back to Home" }));
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("says the order is no longer the driver's on a 404", async () => {
    await renderWithQuery(<ActiveOrderScreen orderId="missing" />);

    expect(
      await screen.findByText("This order is no longer assigned to you"),
    ).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: loading and failure", () => {
  it("shows a skeleton while the order loads", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        return HttpResponse.json(enRoutePickupOrder);
      }),
    );
    await renderWithQuery(<ActiveOrderScreen orderId="order-1" />);

    expect(screen.getByLabelText("Loading the order")).toBeOnTheScreen();
  });

  it("shows an error with Try again, and loads the order on retry", async () => {
    let fails = true;
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        fails
          ? HttpResponse.json({ message: "boom" }, { status: 500 })
          : HttpResponse.json(enRoutePickupOrder),
      ),
    );
    serveEta(null);
    await renderWithQuery(<ActiveOrderScreen orderId="order-1" />);

    expect(
      await screen.findByText(/Could not load this order/),
    ).toBeOnTheScreen();
    fails = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    expect(await nextButton(/Arrived at Pickup/)).toBeOnTheScreen();
  });
});
