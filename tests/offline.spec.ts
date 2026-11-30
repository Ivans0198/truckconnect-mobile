import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  signInAsDriver,
} from "./support/app";

function activeOrder(status: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "o1",
    orderNumber: "TC-2026-00342",
    status,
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
    deliveryContactName: "Reception bay 4",
    deliveryContactPhone: "0390000002",
    deliveryInstructions: "Strict window, late means rejected.",
    pickupWindowStart: "2026-11-26T22:00:00.000Z",
    pickupWindowEnd: "2026-11-26T23:00:00.000Z",
    deliveryWindowStart: "2026-11-27T00:30:00.000Z",
    deliveryWindowEnd: "2026-11-27T01:30:00.000Z",
    totalPallets: 6,
    totalSpaces: 6,
    totalWeightKg: 2400,
    requiresTailLift: true,
    acceptedAt: "2026-11-26T21:42:00.000Z",
    cancellationReason: null,
    events: [
      {
        id: "e1",
        eventType: "STATUS_CHANGED",
        fromStatus: "ASSIGNED",
        toStatus: "ACCEPTED",
        actorId: driverAccount.id,
        actorRole: "DRIVER",
        notes: null,
        createdAt: "2026-11-26T21:42:00.000Z",
      },
    ],
    ...overrides,
  };
}

function page1(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 100, totalPages: 1 };
}

// El back responde las lecturas y la red falla solo en los cambios de estado.
async function serveOrderWithoutSignalOnStatus(page: Page): Promise<void> {
  const order = activeOrder("EN_ROUTE_PICKUP");
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() === "POST" && pathname.endsWith("/status")) {
      return route.abort("connectionfailed");
    }
    if (pathname.endsWith(`/orders/${order.id}`)) {
      return route.fulfill(fulfillJson(order));
    }
    return route.fulfill(fulfillJson(page1([order])));
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
  await serveOrderWithoutSignalOnStatus(page);
});

test.describe("offline queue", () => {
  test("keeps the change on the phone and shows Pending sync", async ({
    page,
  }) => {
    await signInAsDriver(page);
    await page.getByTestId("order-card-o1").click();
    await expect(page.getByText("Active order", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Arrived at Pickup" }).click();

    await expect(
      page.getByRole("button", { name: "Start Loading" }),
    ).toBeVisible();
    await expect(page.getByLabel("Pending sync, 1 change")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
