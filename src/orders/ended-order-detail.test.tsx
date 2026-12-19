import { fireEvent, screen } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  cancelledOrder,
  deliveredOrder,
  orderEvent,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { OrderDetailScreen } from "./order-detail-screen";
import type { Order } from "./types";

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: jest.fn(),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
  useIsFocused: () => true,
}));

const deliveredWithPod: Order = {
  ...deliveredOrder,
  deliveredAt: "2026-11-27T02:05:00.000Z",
  events: [
    orderEvent("ACCEPTED", "EN_ROUTE_PICKUP", "2026-11-26T22:10:00.000Z"),
    orderEvent("IN_TRANSIT", "AT_DELIVERY", "2026-11-27T01:10:00.000Z"),
  ],
  pod: {
    id: "pod-1",
    driverId: deliveredOrder.driverId ?? "driver",
    photoUrl: "https://files.test/photo.jpg",
    photoUploadedAt: "2026-11-27T02:04:00.000Z",
    signatureUrl: "https://files.test/signature.png",
    signedAt: "2026-11-27T02:05:00.000Z",
    signedByName: "Pat Receiving",
    signedByRole: "Warehouse manager",
    signatureLatitude: null,
    signatureLongitude: null,
    notes: "Left at the rear dock.",
    createdAt: "2026-11-27T02:05:00.000Z",
  },
};

async function renderDetail(order: Order): Promise<void> {
  server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)));
  await renderWithQuery(<OrderDetailScreen orderId={order.id} />);
}

beforeEach(() => jest.clearAllMocks());

describe("read-only detail of a delivered order", () => {
  it("shows the status, stops, cargo, client and earnings", async () => {
    await renderDetail(deliveredWithPod);

    expect(await screen.findAllByText("Delivered")).not.toHaveLength(0);
    expect(screen.getByText("TC-1001")).toBeOnTheScreen();
    expect(screen.getByText("12 Dohertys Rd")).toBeOnTheScreen();
    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.getByText("Cargo")).toBeOnTheScreen();
    expect(screen.getByText("Ref: PO-7788")).toBeOnTheScreen();
    expect(screen.getByText("Your earnings")).toBeOnTheScreen();
  });

  it("shows the time of each step of the trip", async () => {
    await renderDetail(deliveredWithPod);

    expect(await screen.findByText("Trip times")).toBeOnTheScreen();
    expect(screen.getByText("En route to pickup")).toBeOnTheScreen();
    expect(screen.getByText("9:10 AM")).toBeOnTheScreen();
    expect(screen.getByText("At delivery")).toBeOnTheScreen();
    expect(screen.getByText("12:10 PM")).toBeOnTheScreen();
    expect(screen.getByText("1:05 PM")).toBeOnTheScreen();
  });

  it("shows when it was delivered and when it was accepted", async () => {
    await renderDetail({
      ...deliveredWithPod,
      acceptedAt: "2026-11-26T21:30:00.000Z",
    });

    expect(await screen.findByText("Delivered at 1:05 PM")).toBeOnTheScreen();
    expect(screen.getByText("Accepted")).toBeOnTheScreen();
    expect(screen.getByText("8:30 AM")).toBeOnTheScreen();
  });

  it("shows the proof of delivery with who received it", async () => {
    await renderDetail(deliveredWithPod);

    expect(await screen.findByText("Proof of delivery")).toBeOnTheScreen();
    expect(screen.getByLabelText("Delivery photo")).toBeOnTheScreen();
    expect(screen.getByLabelText("Receiver signature")).toBeOnTheScreen();
    expect(
      screen.getByText("Received by Pat Receiving (Warehouse manager)"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Left at the rear dock.")).toBeOnTheScreen();
  });

  it("omits the proof of delivery when the back sends none", async () => {
    await renderDetail({ ...deliveredOrder, pod: null });

    await screen.findByText("Cargo");
    expect(screen.queryByText("Proof of delivery")).toBeNull();
  });

  it("does not redirect to the active order and has no advance buttons", async () => {
    await renderDetail(deliveredWithPod);

    await screen.findByText("Cargo");
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Accept|Reject/ })).toBeNull();
    expect(screen.queryByText(/Navigate/)).toBeNull();
    expect(screen.queryByText(/Complete delivery/)).toBeNull();
  });

  it("goes back from the back button", async () => {
    await renderDetail(deliveredWithPod);

    await fireEvent.press(await screen.findByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalled();
  });
});

describe("read-only detail of a cancelled order", () => {
  it("shows the cancellation reason and the cards", async () => {
    await renderDetail(cancelledOrder);

    expect(
      await screen.findByText(
        "Cancelled by the office: Client cancelled the shipment.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Cargo")).toBeOnTheScreen();
    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.getByText("Your earnings")).toBeOnTheScreen();
  });

  it("shows no reason line text when there is none, and no POD or trip times", async () => {
    await renderDetail({ ...cancelledOrder, cancellationReason: null });

    expect(
      await screen.findByText("Cancelled by the office"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Trip times")).toBeNull();
    expect(screen.queryByText("Proof of delivery")).toBeNull();
  });

  it("has no advance, accept or reject buttons", async () => {
    await renderDetail(cancelledOrder);

    await screen.findByText("Cargo");
    expect(screen.queryByRole("button", { name: /Accept|Reject/ })).toBeNull();
    expect(screen.queryByText(/Navigate/)).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
