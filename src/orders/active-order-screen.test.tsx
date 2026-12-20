import { onlineManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { Linking, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { driverAccountFixture } from "@/test/auth-fixtures";
import { fatigueStatusFixture } from "@/test/fatigue-fixtures";
import { swipeNextStep } from "@/test/swipe-next-step";
import {
  fix,
  setLastKnownPosition,
  setLocationPermission,
} from "@/test/native-doubles";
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
import { QueueDrainHost } from "@/test/queue-drain-host";
import { queuedEvidence } from "@/test/queue-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { ApiFailure } from "@/api/api-failure";
import {
  loadErrorMessage,
  loadingLabel,
  RETRY_LABEL,
} from "@/ui/states/messages";
import { fontSize } from "@/theme/tokens";

import { QUEUE_RETRY_BASE_MS } from "@/offline/drain";
import { startTracking, stopTracking } from "@/tracking/tracking";
import { useQueueStore } from "@/offline/queue-store";

import { ActiveOrderScreen } from "./active-order-screen";
import { NEUTRAL_STATUS_LABEL } from "./order-status-label";
import { NEXT_STEP_LOCK_MS } from "./next-step-button";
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
  useIsFocused: () => mockIsFocused,
}));
let mockIsFocused = true;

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
  await renderScreen(order.id);
}

// La pantalla con la cola montada al lado, como la monta el layout de pestañas.
async function renderScreen(orderId: string): Promise<void> {
  await renderWithQuery(
    <GestureHandlerRootView>
      <QueueDrainHost />
      <ActiveOrderScreen orderId={orderId} />
    </GestureHandlerRootView>,
  );
}

// El botón descansa tras cada toque; esto deja pasar ese descanso.
const restButton = () =>
  act(() => {
    jest.advanceTimersByTime(NEXT_STEP_LOCK_MS);
  });

const nextButton = (name: string | RegExp) =>
  screen.findByRole("button", { name });

// Un deslizable de llegada se habilita cuando ya leyó la posición.
const arrivalButton = async (name: string | RegExp) => {
  await waitFor(() =>
    expect(screen.getByRole("button", { name })).toBeEnabled(),
  );
  return screen.getByRole("button", { name });
};

// El teléfono está en la puerta del retiro; quien llega a la entrega lo dice.
const standAt = (lat: number, lng: number) =>
  setLastKnownPosition(fix(lat, lng));

beforeEach(() => {
  standAt(enRoutePickupOrder.pickupLat, enRoutePickupOrder.pickupLng);
  jest.clearAllMocks();
  mockIsFocused = true;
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
    await renderScreen(current.id);

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    expect(await nextButton("Start Loading")).toBeOnTheScreen();
    await restButton();
    await swipeNextStep(await nextButton("Start Loading"));
    expect(await nextButton("Depart to Delivery")).toBeOnTheScreen();

    expect(sent).toEqual(["AT_PICKUP", "LOADING"]);
  });

  it("keeps the Done confirmation on screen while the order advances", async () => {
    let current: Order = enRoutePickupOrder;
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        const body = (await request.json()) as { status: Order["status"] };
        current = { ...current, status: body.status };
        return HttpResponse.json(current);
      }),
    );
    serveEta(null);
    await renderScreen(current.id);

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await act(async () => {
      jest.advanceTimersByTime(NEXT_STEP_LOCK_MS / 2);
    });

    expect(screen.getByText("Done: Arrived at Pickup")).toBeOnTheScreen();
    await restButton();
    expect(screen.queryByText(/^Done:/)).toBeNull();
  });

  it("goes to the proof of delivery from Complete delivery", async () => {
    await renderActive(atDeliveryOrder);

    await swipeNextStep(await nextButton("Complete delivery"));

    expect(mockPush).toHaveBeenCalledWith(`/orders/${atDeliveryOrder.id}/pod`);
  });
});

describe("ActiveOrderScreen: the rest after each step", () => {
  // Sin señal: el cambio se queda en la cola y se puede contar.
  const queuedStatuses = () =>
    useQueueStore
      .getState()
      .actions.map((action) => action.kind === "order-status" && action.status);

  beforeEach(async () => {
    serveOrder(enRoutePickupOrder);
    serveEta(null);
    await renderScreen(enRoutePickupOrder.id);
    await nextButton(/Arrived at Pickup/);
    await act(async () => onlineManager.setOnline(false));
  });

  it("queues one change when the button is tapped twice 300 ms apart", async () => {
    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await swipeNextStep(await nextButton("Start Loading"));

    expect(queuedStatuses()).toEqual(["AT_PICKUP"]);
  });

  it("shows the button as disabled during the rest, without a misleading label", async () => {
    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));

    const button = await nextButton("Start Loading");
    expect(button).toBeDisabled();
    expect(button).toHaveProp("accessibilityLabel", "Start Loading");
  });

  it("queues the next change when the tap comes after the rest", async () => {
    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await restButton();
    expect(await nextButton("Start Loading")).toBeEnabled();
    await swipeNextStep(await nextButton("Start Loading"));

    expect(queuedStatuses()).toEqual(["AT_PICKUP", "LOADING"]);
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
    await renderWithQuery(
      <GestureHandlerRootView>
        <ActiveOrderScreen orderId={atPickupOrder.id} />
      </GestureHandlerRootView>,
    );

    await screen.findByText("At pickup");

    expect(asked).toBe(false);
  });
});

describe("ActiveOrderScreen: the status card at the site", () => {
  it.each([
    [atPickupOrder, "At the pickup site", "12 Dohertys Rd"],
    [loadingOrder, "At the pickup site", "12 Dohertys Rd"],
    [atDeliveryOrder, "At the delivery site", "88 Swanston St"],
  ])(
    "says the driver is at the site, with no countdown, when %#",
    async (order, message, address) => {
      await renderActive(order, etaFixture);

      const card = within(await screen.findByTestId("trip-status-card"));

      expect(card.getByText(message)).toBeOnTheScreen();
      expect(card.getByText(address)).toBeOnTheScreen();
      expect(card.queryByText(/min$|km left|ETA/)).toBeNull();
    },
  );

  it("drops the countdown to the pickup when the driver arrives", async () => {
    await renderActive(enRoutePickupOrder, etaFixture);
    await screen.findByText("18 min");

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));

    expect(await screen.findByText("At the pickup site")).toBeOnTheScreen();
    expect(screen.queryByText("18 min")).toBeNull();
    expect(screen.queryByText(/km left/)).toBeNull();
  });

  it("does not reuse the pickup countdown for the delivery leg", async () => {
    await renderActive(enRoutePickupOrder, etaFixture);
    await screen.findByText("18 min");
    onlineManager.setOnline(false);

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await restButton();
    await swipeNextStep(await nextButton("Start Loading"));
    await restButton();
    // La salida pide una foto de la carga; sin red, espera en la cola.
    await act(() =>
      useQueueStore.setState(({ actions }) => ({
        actions: [
          ...actions,
          queuedEvidence({
            orderId: enRoutePickupOrder.id,
            driverId: driverAccountFixture.id,
          }),
        ],
      })),
    );
    await swipeNextStep(await nextButton("Depart to Delivery"));

    expect(await screen.findByText("to 88 Swanston St")).toBeOnTheScreen();
    expect(screen.queryByText("18 min")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Navigate to delivery" }),
    ).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: the ETA with a step the back has not taken", () => {
  it("does not ask for the delivery ETA until the departure is sent", async () => {
    let asked = false;
    let sends = 0;
    server.use(
      http.post(apiUrl("/orders/:id/status"), () => {
        sends += 1;
        return HttpResponse.json(
          { statusCode: 500, message: "Boom", error: "Internal Server Error" },
          { status: 500 },
        );
      }),
    );
    await renderActive(loadingOrder);
    server.use(
      http.get(apiUrl("/tracking/order/:id/eta"), () => {
        asked = true;
        return HttpResponse.json(etaFixture);
      }),
    );

    await swipeNextStep(await nextButton("Depart to Delivery"));
    await waitFor(() => expect(sends).toBeGreaterThan(0));

    expect(screen.getByText("to 88 Swanston St")).toBeOnTheScreen();
    expect(asked).toBe(false);
    expect(screen.queryByText("18 min")).toBeNull();
  });
});

describe("ActiveOrderScreen: the stop", () => {
  it.each([[acceptedOrder], [enRoutePickupOrder]])(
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

  it.each([[atPickupOrder], [loadingOrder]])(
    "shows the pickup without Navigate to pickup once there, when %#",
    async (order) => {
      await renderActive(order);

      expect(await screen.findByText("Pick up at")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Navigate to pickup" }),
      ).toBeNull();
    },
  );

  it("shows the delivery with Navigate to delivery when in transit", async () => {
    await renderActive(inTransitOrder);

    expect(await screen.findByText("Drop off at")).toBeOnTheScreen();
    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Navigate to delivery" }),
    ).toBeOnTheScreen();
  });

  it("shows the delivery without Navigate to delivery once there", async () => {
    await renderActive(atDeliveryOrder);

    expect(await screen.findByText("Drop off at")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Navigate to delivery" }),
    ).toBeNull();
  });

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
    // Una nota en la parada y otra en la tarjeta Cargo: duplicarla es aceptado.
    expect(screen.getAllByText("Tail-lift required")).toHaveLength(2);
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

  it("says the day was not closed instead of the hours after 24 hours", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({
          ...fatigueStatusFixture,
          hoursWorked: 59.35,
          dayStartedAt: new Date(Date.now() - 25 * 3_600_000).toISOString(),
        }),
      ),
    );
    await renderActive(inTransitOrder);

    expect(await screen.findByText("Day not closed")).toBeOnTheScreen();
    expect(screen.getByText("Fatigue status")).toBeOnTheScreen();
    expect(screen.queryByText(/of 12h/)).not.toBeOnTheScreen();
    expect(screen.queryByText("Last break")).not.toBeOnTheScreen();
    expect(screen.queryByText(/to next break/)).not.toBeOnTheScreen();
  });

  it("keeps the hours when the day started 24 hours ago or less", async () => {
    server.use(
      http.get(apiUrl("/fatigue/status"), () =>
        HttpResponse.json({
          ...fatigueStatusFixture,
          dayStartedAt: new Date(Date.now() - 23 * 3_600_000).toISOString(),
        }),
      ),
    );
    await renderActive(inTransitOrder);

    expect(await screen.findByText("5h 30m of 12h")).toBeOnTheScreen();
    expect(screen.queryByText("Day not closed")).not.toBeOnTheScreen();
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
      await screen.findByText(
        loadErrorMessage("your hours", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Today's progress")).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: without signal", () => {
  // La orden del back cambia con cada POST que acepta.
  function serveBack(sent: string[] = []): void {
    let current: Order = enRoutePickupOrder;
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        const body = (await request.json()) as { status: Order["status"] };
        sent.push(body.status);
        current = {
          ...current,
          status: body.status,
          events: [
            orderEvent(current.status, body.status, "2026-11-26T22:20:00.000Z"),
          ],
        };
        return HttpResponse.json(current);
      }),
    );
    serveEta(null);
  }

  async function goOffline(): Promise<void> {
    await act(async () => onlineManager.setOnline(false));
  }

  async function goOnline(): Promise<void> {
    await act(async () => onlineManager.setOnline(true));
  }

  it("moves on at once and shows Pending sync with the number of changes", async () => {
    serveBack();
    await renderScreen("order-1");
    await nextButton(/Arrived at Pickup/);
    await goOffline();

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));

    expect(await nextButton("Start Loading")).toBeOnTheScreen();
    expect(screen.getByText("At pickup")).toBeOnTheScreen();
    expect(screen.getByLabelText("Pending sync, 1 change")).toBeOnTheScreen();
    expect(screen.getByText("1 change")).toBeOnTheScreen();
    await restButton();
    await swipeNextStep(await nextButton("Start Loading"));
    expect(await screen.findByText("2 changes")).toBeOnTheScreen();
  });

  it("sends the changes in the order they were made once the signal is back, and clears the notice", async () => {
    const sent: string[] = [];
    serveBack(sent);
    await renderScreen("order-1");
    await nextButton(/Arrived at Pickup/);
    await goOffline();
    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await restButton();
    await swipeNextStep(await nextButton("Start Loading"));
    expect(sent).toEqual([]);

    await goOnline();

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP", "LOADING"]));
    await waitFor(() =>
      expect(screen.queryAllByText("Pending sync")).toHaveLength(0),
    );
    expect(await nextButton("Depart to Delivery")).toBeOnTheScreen();
  });

  it("keeps the change and tries again after a temporary error", async () => {
    let isUp = false;
    const sent: string[] = [];
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        sent.push(((await request.json()) as { status: string }).status);
        return isUp
          ? HttpResponse.json({ ...enRoutePickupOrder, status: "AT_PICKUP" })
          : HttpResponse.json({ message: "down" }, { status: 503 });
      }),
    );
    serveEta(null);
    await renderScreen("order-1");

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
    expect(screen.getByLabelText("Pending sync, 1 change")).toBeOnTheScreen();

    isUp = true;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(QUEUE_RETRY_BASE_MS);
    });

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP", "AT_PICKUP"]));
    await waitFor(() =>
      expect(screen.queryAllByText("Pending sync")).toHaveLength(0),
    );
  });

  it("tells the driver when the back rejects the change for good and shows the real status", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
      ),
    );
    serveEta(null);
    await renderScreen("order-1");

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));

    expect(
      await screen.findByText(/the change was not saved. Try again/),
    ).toBeOnTheScreen();
    expect(screen.queryAllByText("Pending sync")).toHaveLength(0);
    expect(await screen.findByText("En route to pickup")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("puts the slider back to Swipe to confirm on the same step after a rejection", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
      ),
    );
    serveEta(null);
    await renderScreen("order-1");

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await screen.findByText(/the change was not saved. Try again/);

    expect(screen.queryByText(/^Done:/)).toBeNull();
    expect(screen.getByText("Swipe to confirm")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: /Arrived at Pickup/ }),
    ).not.toBeDisabled();
  });

  it("lets the driver dismiss the notice", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
      ),
    );
    serveEta(null);
    await renderScreen("order-1");
    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));
    await screen.findByText(/the change was not saved. Try again/);

    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));

    expect(
      screen.queryByText(/the change was not saved. Try again/),
    ).toBeNull();
  });

  it("goes back to Home when the back says the order was cancelled", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(cancelledOrder)),
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "Order is cancelled" }, { status: 400 }),
      ),
    );
    serveEta(null);
    await onlineManager.setOnline(false);
    await renderScreen("order-1");
    await goOnline();

    await waitFor(() =>
      expect(screen.queryAllByText("Pending sync")).toHaveLength(0),
    );
    expect(
      await screen.findByText(/was cancelled by the office/),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(CANCELLED_NOTICE_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("takes a repeated step as done, with no notice", async () => {
    // Otro teléfono ya había pasado la orden a LOADING.
    let current: Order = atPickupOrder;
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
      http.post(apiUrl("/orders/:id/status"), () => {
        current = loadingOrder;
        return HttpResponse.json({ message: "Already there" }, { status: 400 });
      }),
    );
    serveEta(null);
    await renderScreen("order-1");

    await swipeNextStep(await nextButton("Start Loading"));

    await waitFor(() =>
      expect(screen.queryAllByText("Pending sync")).toHaveLength(0),
    );
    expect(screen.queryByText(/not sent/)).toBeNull();
    expect(await screen.findByText("Loading")).toBeOnTheScreen();
  });

  it("still goes to the proof of delivery at AT_DELIVERY without signal", async () => {
    standAt(inTransitOrder.deliveryLat, inTransitOrder.deliveryLng);
    serveBack();
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(inTransitOrder)),
    );
    await renderScreen(inTransitOrder.id);
    await nextButton("Arrived at Delivery");
    await goOffline();

    await swipeNextStep(await arrivalButton("Arrived at Delivery"));
    await restButton();
    await swipeNextStep(await nextButton("Complete delivery"));

    expect(mockPush).toHaveBeenCalledWith(`/orders/${inTransitOrder.id}/pod`);
    expect(screen.getByLabelText("Pending sync, 1 change")).toBeOnTheScreen();
  });

  it("shows the time of the tap with the pending mark, then the time the back recorded", async () => {
    serveBack();
    await renderScreen("order-1");
    await nextButton(/Arrived at Pickup/);
    await goOffline();
    // 9:15 AM en Melbourne.
    jest.setSystemTime(new Date("2026-11-26T22:15:00.000Z"));

    await swipeNextStep(await arrivalButton(/Arrived at Pickup/));

    expect(
      await screen.findByLabelText(
        "Reached pickup, current step, since 9:15 AM, Pending sync",
      ),
    ).toBeOnTheScreen();

    await goOnline();

    expect(
      await screen.findByLabelText(
        "Reached pickup, current step, since 9:20 AM",
      ),
    ).toBeOnTheScreen();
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
      await screen.findByText(/was cancelled by the office/),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(CANCELLED_NOTICE_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it.each([
    [
      "with the reason",
      cancelledOrder,
      "TC-1001 was cancelled by the office: Client cancelled the shipment.",
    ],
    [
      "without a reason",
      { ...cancelledOrder, cancellationReason: null },
      "TC-1001 was cancelled by the office",
    ],
  ])("names the cancelled order %s", async (_name, order, message) => {
    await renderActive(order);

    expect(await screen.findByText(message)).toBeOnTheScreen();
  });

  it.each([[cancelledOrder], [deliveredOrder]])(
    "offers the read-only detail of an ended order %#",
    async (order) => {
      await renderActive(order);

      await fireEvent.press(
        await screen.findByRole("button", { name: "View details" }),
      );

      expect(mockPush).toHaveBeenCalledWith(`/orders/${order.id}`);
    },
  );

  it("does not navigate while another screen is on top of it", async () => {
    mockIsFocused = false;
    await renderActive(cancelledOrder);
    await screen.findByText(/was cancelled by the office/);

    await act(async () => {
      jest.advanceTimersByTime(CANCELLED_NOTICE_MS);
    });

    expect(mockReplace).not.toHaveBeenCalled();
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
  it("shows a skeleton announced as a load while the order loads", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        return HttpResponse.json(enRoutePickupOrder);
      }),
    );
    await renderScreen("order-1");

    expect(
      screen.getByRole("progressbar", { name: loadingLabel("this order") }),
    ).toBeOnTheScreen();
  });

  it("shows the common server text with Try again, and loads the order on retry", async () => {
    let fails = true;
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        fails
          ? HttpResponse.json({ message: "boom" }, { status: 500 })
          : HttpResponse.json(enRoutePickupOrder),
      ),
    );
    serveEta(null);
    await renderScreen("order-1");

    expect(
      await screen.findByText(
        loadErrorMessage("this order", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
    fails = false;
    await fireEvent.press(screen.getByRole("button", { name: RETRY_LABEL }));

    expect(await nextButton(/Arrived at Pickup/)).toBeOnTheScreen();
  });

  it("says there is no signal and loads by itself when it comes back", async () => {
    onlineManager.setOnline(false);
    serveOrder(enRoutePickupOrder);
    serveEta(null);
    await renderScreen("order-1");

    expect(
      await screen.findByText(
        loadErrorMessage("this order", new ApiFailure("offline", undefined)),
      ),
    ).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(true));

    expect(await nextButton(/Arrived at Pickup/)).toBeOnTheScreen();
  });

  it("offers no Try again on a 404, only a way back", async () => {
    await renderWithQuery(<ActiveOrderScreen orderId="missing" />);

    await screen.findByText("This order is no longer assigned to you");

    expect(screen.queryByRole("button", { name: RETRY_LABEL })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Back to Home" }),
    ).toBeOnTheScreen();
  });

  it("shows the neutral status label when the contract does not declare the status", async () => {
    await renderActive({
      ...enRoutePickupOrder,
      status: "ON_HOLD" as Order["status"],
    });

    expect(await screen.findByText(NEUTRAL_STATUS_LABEL)).toBeOnTheScreen();
  });
});

describe("ActiveOrderScreen: location sharing", () => {
  afterEach(() => stopTracking());

  it("shows the TruckConnect tracking strip with the order number while tracking runs", async () => {
    await startTracking({ id: enRoutePickupOrder.id, orderNumber: "TC-1001" });

    await renderActive(enRoutePickupOrder);

    expect(await screen.findByText("TruckConnect tracking")).toBeOnTheScreen();
    expect(screen.getByText("Order TC-1001")).toBeOnTheScreen();
    expect(screen.queryByText("Location isn't being shared")).toBeNull();
  });

  it("sets the strip text at the body size or larger", async () => {
    await startTracking({ id: enRoutePickupOrder.id, orderNumber: "TC-1001" });

    await renderActive(enRoutePickupOrder);

    for (const text of [
      await screen.findByText("TruckConnect tracking"),
      screen.getByText("Order TC-1001"),
    ]) {
      expect(
        StyleSheet.flatten(text.props.style)?.fontSize,
      ).toBeGreaterThanOrEqual(fontSize.body);
    }
  });

  it("shows no strip when tracking is not running", async () => {
    await renderActive(enRoutePickupOrder);
    await screen.findByText("Active order");

    expect(screen.queryByText("TruckConnect tracking")).toBeNull();
  });

  it("says the location is not shared and opens the settings when the permission is denied", async () => {
    setLocationPermission("denied");
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue(undefined);

    await renderActive(enRoutePickupOrder);

    expect(
      await screen.findByText("Location isn't being shared"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Open settings" }),
    );
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("TruckConnect tracking")).toBeNull();
  });

  it("does not warn when the permission is given", async () => {
    await renderActive(enRoutePickupOrder);
    await screen.findByText("Active order");

    expect(screen.queryByText("Location isn't being shared")).toBeNull();
  });
});

describe("ActiveOrderScreen: where the queue notice sits", () => {
  const NOTICE = "Your last changes were not sent";
  const noticeFor = (orderId: string) => ({
    subject: "order" as const,
    orderId,
    orderNumber: "TC-1001",
    message: `${NOTICE}. Check the order.`,
  });

  beforeEach(() => {
    useQueueStore.setState({ notices: [] });
  });

  it("puts the notice inside the screen, after the Active order header", async () => {
    useQueueStore.getState().addNotice(noticeFor(atDeliveryOrder.id));
    await renderActive(atDeliveryOrder);

    const notice = await screen.findByText(/Your last changes were not sent/);
    const header = screen.getByText("Active order");
    const order = JSON.stringify(screen.toJSON());
    expect(order.indexOf("Active order")).toBeLessThan(order.indexOf(NOTICE));
    expect(notice).toBeOnTheScreen();
    expect(header).toBeOnTheScreen();
    const root = screen.toJSON();
    expect(Array.isArray(root)).toBe(false);
  });

  it("puts the notice inside MessageScreen next to the cancelled message", async () => {
    useQueueStore.getState().addNotice(noticeFor(cancelledOrder.id));
    await renderActive(cancelledOrder);

    const message = await screen.findByText(/was cancelled by the office/);
    const container = message.parent;
    expect(container).not.toBeNull();
    expect(
      within(container!).getByText(/Your last changes were not sent/),
    ).toBeOnTheScreen();
  });

  it("shows the notice on the reassigned-order screen (404)", async () => {
    useQueueStore.getState().addNotice(noticeFor("missing"));
    await renderWithQuery(<ActiveOrderScreen orderId="missing" />);

    const message = await screen.findByText(
      "This order is no longer assigned to you",
    );
    expect(
      within(message.parent!).getByText(/Your last changes were not sent/),
    ).toBeOnTheScreen();
  });

  it("keeps the notice below the safe area padding", async () => {
    useQueueStore.getState().addNotice(noticeFor(atDeliveryOrder.id));
    serveOrder(atDeliveryOrder);
    serveEta(null);
    await renderWithQuery(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 640 },
          insets: { top: 24, left: 0, right: 0, bottom: 0 },
        }}
      >
        <GestureHandlerRootView>
          <ActiveOrderScreen orderId={atDeliveryOrder.id} />
        </GestureHandlerRootView>
      </SafeAreaProvider>,
    );
    await screen.findByText("Active order");

    const root = screen.toJSON();
    expect(Array.isArray(root)).toBe(false);
    // La raíz es el GestureHandlerRootView que pide el control de Next step;
    // la pantalla es su único hijo.
    const gestureRoot = root as unknown as { children: unknown[] };
    const screenView = gestureRoot.children[0] as unknown as {
      props: { style: unknown };
      children: unknown[];
    };
    const flat = StyleSheet.flatten(screenView.props.style as never) as {
      paddingTop?: number;
    };
    expect(flat.paddingTop).toBe(24);
    expect(JSON.stringify(screenView.children)).toContain(NOTICE);
  });

  it("renders no notice container without a notice, and drops it on Dismiss", async () => {
    await renderActive(atDeliveryOrder);
    await screen.findByText("Active order");
    expect(screen.queryByText(/Your last changes were not sent/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();

    await act(async () => {
      useQueueStore.getState().addNotice(noticeFor(atDeliveryOrder.id));
    });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Dismiss" }),
    );
    expect(screen.queryByText(/Your last changes were not sent/)).toBeNull();
  });

  it("shows only the order notice of its order, never an incident notice", async () => {
    await renderActive(atDeliveryOrder);
    await screen.findByText("Active order");

    await act(async () => {
      useQueueStore.getState().addNotice(noticeFor("another-order"));
      useQueueStore.getState().addNotice({
        subject: "incident",
        draftId: atDeliveryOrder.id,
        message: "Your report was not accepted",
      });
    });
    expect(screen.queryByText(/Your last changes were not sent/)).toBeNull();
    expect(screen.queryByText(/Your report was not accepted/)).toBeNull();

    await act(async () => {
      useQueueStore.getState().addNotice(noticeFor(atDeliveryOrder.id));
    });
    expect(
      await screen.findByText(/Your last changes were not sent/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Your report was not accepted/)).toBeNull();
  });
});

describe("ActiveOrderScreen: the Report incident button", () => {
  it("opens the report form with this order chosen", async () => {
    await renderActive(inTransitOrder);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Report incident" }),
    );

    expect(mockPush).toHaveBeenCalledWith(
      `/incidents/new?orderId=${inTransitOrder.id}`,
    );
  });
});

describe("ActiveOrderScreen: the cargo", () => {
  const cargoCard = () => screen.getByText("Cargo").parent as never;

  it("shows the summary and the Cargo card on the way to pickup", async () => {
    await renderActive(enRoutePickupOrder);

    expect(await screen.findByTestId("cargo-summary")).toHaveTextContent(
      "8 pallets · 3,200 kg · Tail-lift",
    );
    const card = within(cargoCard());
    expect(card.getByText("Pallets")).toBeOnTheScreen();
    expect(card.getByText("Spaces")).toBeOnTheScreen();
    expect(card.getByText("3,200 kg")).toBeOnTheScreen();
    expect(card.getByText("1.8 m")).toBeOnTheScreen();
    expect(card.getByText("Packaged groceries")).toBeOnTheScreen();
  });

  it.each([
    [atPickupOrder],
    [loadingOrder],
    [inTransitOrder],
    [atDeliveryOrder],
  ])("shows the summary and the Cargo card when %#", async (order) => {
    await renderActive(order);

    expect(await screen.findByTestId("cargo-summary")).toBeOnTheScreen();
    expect(screen.getByText("Cargo")).toBeOnTheScreen();
  });

  it("keeps the summary outside the scroll and the card inside it", async () => {
    await renderActive(inTransitOrder);

    const scroll = await screen.findByTestId("active-order-scroll");
    expect(within(scroll).queryByTestId("cargo-summary")).not.toBeOnTheScreen();
    expect(within(scroll).getByText("Cargo")).toBeOnTheScreen();
  });

  it("shows Tail-lift required in the card only when it is required", async () => {
    await renderActive({ ...inTransitOrder, requiresTailLift: true });

    await screen.findByText("Cargo");
    expect(
      within(cargoCard()).getByText("Tail-lift required"),
    ).toBeOnTheScreen();
  });

  it("leaves Tail-lift required out of the card when it is not required", async () => {
    await renderActive({ ...inTransitOrder, requiresTailLift: false });

    await screen.findByText("Cargo");
    expect(
      within(cargoCard()).queryByText("Tail-lift required"),
    ).not.toBeOnTheScreen();
    expect(screen.getByTestId("cargo-summary")).not.toHaveTextContent(
      "Tail-lift",
    );
  });

  it("puts the card after the stop and before Report incident", async () => {
    await renderActive(inTransitOrder);

    await screen.findByText("Cargo");
    const text = JSON.stringify(screen.toJSON());
    const stop = text.indexOf("Drop off at");
    const cargo = text.indexOf('"Cargo"');
    const report = text.indexOf("Report incident");
    expect(stop).toBeGreaterThan(-1);
    expect(cargo).toBeGreaterThan(stop);
    expect(report).toBeGreaterThan(cargo);
  });

  it.each([[deliveredOrder], [cancelledOrder]])(
    "shows neither the summary nor the card when the order has ended %#",
    async (order) => {
      await renderActive(order);

      await screen.findByText(
        /This order was delivered|was cancelled by the office/,
      );
      expect(screen.queryByTestId("cargo-summary")).not.toBeOnTheScreen();
      expect(screen.queryByText("Cargo")).not.toBeOnTheScreen();
    },
  );

  it("shows a long description in full", async () => {
    const description = "Packaged groceries and chilled dairy. "
      .repeat(3)
      .trim();
    await renderActive({ ...inTransitOrder, description });

    expect(await screen.findByText(description)).toBeOnTheScreen();
  });
});
