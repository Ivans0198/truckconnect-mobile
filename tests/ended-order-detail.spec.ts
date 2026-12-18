import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  signInAsDriver,
  viewports,
} from "./support/app";

const base = {
  id: "o1",
  orderNumber: "TC-2026-00342",
  status: "DELIVERED",
  driverId: driverAccount.id,
  pickupAddress: "42 Boundary Rd",
  pickupSuburb: "Laverton North",
  pickupPostcode: "3026",
  pickupLat: -37.8,
  pickupLng: 144.78,
  pickupContactName: "Mark",
  pickupContactPhone: "0412555901",
  pickupInstructions: null,
  deliveryAddress: "Woolworths DC Mulgrave",
  deliverySuburb: "Mulgrave",
  deliveryPostcode: "3170",
  deliveryLat: -37.92,
  deliveryLng: 145.2,
  deliveryContactName: null,
  deliveryContactPhone: null,
  deliveryInstructions: "Reception bay 4",
  pickupWindowStart: "2026-11-26T22:00:00.000Z",
  pickupWindowEnd: "2026-11-26T23:00:00.000Z",
  deliveryWindowStart: "2026-11-27T00:00:00.000Z",
  deliveryWindowEnd: "2026-11-27T01:00:00.000Z",
  totalPallets: 6,
  totalSpaces: 6,
  maxHeightM: 1.4,
  totalWeightKg: 2400,
  description: "Packaged retail goods",
  requiresTailLift: true,
  externalReference: "PC-89734",
  driverPayoutCents: 33_600,
  estimatedDistanceKm: 42.8,
  acceptedAt: "2026-11-26T21:30:00.000Z",
  deliveredAt: "2026-11-27T00:40:00.000Z",
  cancelledAt: null,
  cancellationReason: null,
  events: [
    {
      id: "e1",
      eventType: "STATUS_CHANGED",
      fromStatus: "ACCEPTED",
      toStatus: "EN_ROUTE_PICKUP",
      actorId: driverAccount.id,
      actorRole: "DRIVER",
      notes: null,
      createdAt: "2026-11-26T22:05:00.000Z",
    },
    {
      id: "e2",
      eventType: "STATUS_CHANGED",
      fromStatus: "IN_TRANSIT",
      toStatus: "AT_DELIVERY",
      actorId: driverAccount.id,
      actorRole: "DRIVER",
      notes: null,
      createdAt: "2026-11-27T00:20:00.000Z",
    },
  ],
  // Imágenes sin red: un data URI de 1x1 evita pedir a un host real.
  pod: {
    id: "pod1",
    driverId: driverAccount.id,
    photoUrl:
      "data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==",
    photoUploadedAt: "2026-11-27T00:39:00.000Z",
    signatureUrl:
      "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==",
    signedAt: "2026-11-27T00:40:00.000Z",
    signedByName: "Pat Receiving",
    signedByRole: "Warehouse manager",
    signatureLatitude: null,
    signatureLongitude: null,
    notes: null,
    createdAt: "2026-11-27T00:40:00.000Z",
  },
};

const cancelled = {
  ...base,
  status: "CANCELLED",
  deliveredAt: null,
  events: [],
  pod: null,
  cancelledAt: "2026-11-26T22:30:00.000Z",
  cancellationReason: "Client cancelled the shipment.",
};

async function serveFatigue(page: Page): Promise<void> {
  await page.route("**/fatigue/**", (route) => {
    const url = route.request().url();
    if (url.includes("/fatigue/status")) {
      return route.fulfill(
        fulfillJson({
          state: "working",
          driverId: driverAccount.id,
          hoursWorked: 1,
          breakMinutes: 0,
          dayStartedAt: null,
          lastBreakEndAt: null,
          nextBreakDueAt: null,
          hoursRemaining: 6.5,
        }),
      );
    }
    if (url.includes("/fatigue/week-summary")) {
      return route.fulfill(
        fulfillJson({ totalHoursWorked: 0, remainingHours: 72, byDay: [] }),
      );
    }
    return route.fulfill(fulfillJson([]));
  });
}

async function serve(page: Page, order: { id: string }): Promise<void> {
  await serveFatigue(page);
  await page.route("**/orders**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(`/orders/${order.id}`)) {
      return route.fulfill(fulfillJson(order));
    }
    const isInProgress = url.searchParams.has("status");
    return route.fulfill(
      fulfillJson({
        items: isInProgress ? [] : [order],
        total: isInProgress ? 0 : 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    );
  });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`ended order detail @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("delivered", async ({ page }) => {
      await serve(page, base);
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${base.id}`).click();

      await expect(page.getByText("Trip times")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Accept|Reject|Navigate/ }),
      ).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `ended-order-delivered-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("delivered, proof of delivery", async ({ page }) => {
      await serve(page, base);
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${base.id}`).click();

      const pod = page.getByText("Proof of delivery");
      await pod.scrollIntoViewIfNeeded();
      await expect(
        page.getByText("Received by Pat Receiving (Warehouse manager)"),
      ).toBeVisible();
      await expect(page).toHaveScreenshot(`ended-order-pod-${vp.name}.png`, {
        animations: "disabled",
      });
    });

    test("cancelled", async ({ page }) => {
      await serve(page, cancelled);
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${cancelled.id}`).click();

      await expect(
        page.getByText(
          "Cancelled by the office: Client cancelled the shipment.",
        ),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `ended-order-cancelled-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });
  });
}
