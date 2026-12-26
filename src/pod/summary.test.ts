import type { OrderWithPending } from "@/offline/pending";
import {
  AT_DELIVERY_ARRIVED_AT,
  atDeliveryOrder,
  photoAndSignatureDraft,
  podPhotoFile,
  podSignatureFile,
} from "@/test/order-fixtures";

import { arrivedAtOf, podSummaryOf } from "./summary";

function withPending(
  overrides: Partial<OrderWithPending> = {},
): OrderWithPending {
  return {
    ...atDeliveryOrder,
    hasPendingSync: false,
    pendingSteps: [],
    pendingDelivery: null,
    ...overrides,
  };
}

const COMPLETE = {
  ...photoAndSignatureDraft,
  photo: podPhotoFile,
  signature: podSignatureFile,
};

describe("arrivedAtOf", () => {
  it("reads the arrival from the AT_DELIVERY event of the history", () => {
    expect(arrivedAtOf(withPending())).toBe(AT_DELIVERY_ARRIVED_AT);
  });

  it("reads the arrival from the pending step when the history has none", () => {
    const order = withPending({
      events: [],
      pendingSteps: [
        { status: "AT_DELIVERY", tappedAt: "2026-11-27T01:12:00.000Z" },
      ],
    });

    expect(arrivedAtOf(order)).toBe("2026-11-27T01:12:00.000Z");
  });

  it("is null without an event or a pending step", () => {
    expect(arrivedAtOf(withPending({ events: undefined }))).toBeNull();
  });
});

describe("podSummaryOf", () => {
  it("names every unit of mixed cargo and never 0 pallets", () => {
    const order = withPending({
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
      ],
    });

    expect(podSummaryOf(order, COMPLETE).cargo).toBe("2.5 m³, 12 items");
  });

  it("builds the card from the order and the draft", () => {
    const summary = podSummaryOf(withPending(), COMPLETE);

    expect(summary).toEqual({
      deliverySuburb: atDeliveryOrder.deliverySuburb,
      deliveryAddress: atDeliveryOrder.deliveryAddress,
      arrivedAt: AT_DELIVERY_ARRIVED_AT,
      unloadedAt: podPhotoFile.capturedAt,
      timeOnSite: "20 min",
      signedByName: "Pat Receiving",
      signedByRole: "Dock manager",
      signedAt: podSignatureFile.capturedAt,
      cargo: "8 pallets",
      payoutCents: atDeliveryOrder.driverPayoutCents,
    });
  });

  it("leaves the role out when the driver did not enter one", () => {
    const summary = podSummaryOf(withPending(), {
      ...COMPLETE,
      receiverRole: "  ",
    });

    expect(summary.signedByRole).toBeNull();
  });

  it("has no time on site without an arrival", () => {
    const summary = podSummaryOf(withPending({ events: [] }), COMPLETE);

    expect(summary.arrivedAt).toBeNull();
    expect(summary.timeOnSite).toBeNull();
  });
});
