import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  atDeliveryOrder,
  inTransitOrder,
  deliveredOrder,
  photoAndSignatureDraft,
  photoOnlyDraft,
} from "@/test/order-fixtures";
import { DRIVER_ID, queuedStatus } from "@/test/queue-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { useQueueStore } from "@/offline/queue-store";
import type { Order } from "@/orders/types";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodEntry } from "./pod-entry";
import type { PodDraft } from "./types";

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
}));

beforeEach(() => {
  mockReplace.mockClear();
  mockBack.mockClear();
});

function serveOrder(order: Order): void {
  server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)));
}

function seed(draft: PodDraft): void {
  usePodDraftStore.setState({
    drafts: { [draftKeyOf(draft)]: draft },
  });
}

async function renderEntry(order: Order): Promise<void> {
  serveOrder(order);
  await renderWithQuery(<PodEntry orderId={order.id} />);
}

describe("PodEntry", () => {
  it("starts at the photo step when the order has no draft", async () => {
    await renderEntry(atDeliveryOrder);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${atDeliveryOrder.id}/pod/photo`,
      ),
    );
  });

  it.each([
    ["signature", photoOnlyDraft],
    ["confirm", photoAndSignatureDraft],
  ])("resumes at the saved %s step", async (step, draft) => {
    seed(draft);

    await renderEntry(atDeliveryOrder);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${atDeliveryOrder.id}/pod/${step}`,
      ),
    );
  });

  it("ignores the draft of another driver", async () => {
    seed({ ...photoOnlyDraft, driverId: "someone-else" });

    await renderEntry(atDeliveryOrder);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${atDeliveryOrder.id}/pod/photo`,
      ),
    );
  });

  it("shows a skeleton while the order loads", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () => new Promise<never>(() => {})),
    );

    await renderWithQuery(<PodEntry orderId="order-1" />);

    expect(screen.getByLabelText("Loading the order")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("shows the error with Try again, and tries again", async () => {
    server.use(
      http.get(
        apiUrl("/orders/:id"),
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await renderWithQuery(<PodEntry orderId="order-1" />);
    await screen.findByRole("button", { name: "Try again" });
    serveOrder(atDeliveryOrder);

    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  });

  it.each([
    ["in transit", inTransitOrder, /in transit/i],
    ["delivered", deliveredOrder, /delivered/i],
  ])(
    "shows the state and Back to the order, with no camera, when the order is %s",
    async (_name, order, text) => {
      await renderEntry(order);

      expect(await screen.findByText(text)).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Back to the order" }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("camera-view")).toBeNull();
      expect(mockReplace).not.toHaveBeenCalled();
    },
  );

  it("counts a status change waiting in the queue", async () => {
    useQueueStore.setState({
      actions: [
        queuedStatus({
          driverId: DRIVER_ID,
          orderId: inTransitOrder.id,
          status: "AT_DELIVERY",
        }),
      ],
    });

    await renderEntry(inTransitOrder);
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());

    expect(mockReplace).toHaveBeenCalledWith(
      `/orders/${inTransitOrder.id}/pod/photo`,
    );
  });

  it("goes back to the order from Back to the order", async () => {
    await renderEntry(deliveredOrder);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Back to the order" }),
    );

    expect(mockBack).toHaveBeenCalled();
  });
});
