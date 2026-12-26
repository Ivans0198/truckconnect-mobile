import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  expectFullPageScreenshot,
  mockWorkingFatigue,
  signInAsDriver,
  standAtSite,
  viewports,
  palletLines,
} from "./support/app";
import { mockEvidence } from "./support/evidence";
import { swipeNextStep } from "./support/swipe";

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
    cargoLines: palletLines(6),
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
  await standAtSite(page, { lat: order.pickupLat, lng: order.pickupLng });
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
  await mockEvidence(page);
}

// El back rechaza el cambio para siempre (409): la cola lo suelta y avisa.
async function serveOrderRejectingStatus(page: Page): Promise<void> {
  const order = activeOrder("EN_ROUTE_PICKUP");
  await standAtSite(page, { lat: order.pickupLat, lng: order.pickupLng });
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() === "POST" && pathname.endsWith("/status")) {
      return route.fulfill(
        fulfillJson({ message: "Order status cannot change" }, 409),
      );
    }
    if (pathname.endsWith(`/orders/${order.id}`)) {
      return route.fulfill(fulfillJson(order));
    }
    return route.fulfill(fulfillJson(page1([order])));
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  await mockEvidence(page);
}

// El back dice que el teléfono está lejos, aunque la app lo dio por llegado.
async function serveOrderRejectingArrival(
  page: Page,
  code: "TOO_FAR_FROM_SITE" | "LOCATION_REQUIRED" = "TOO_FAR_FROM_SITE",
): Promise<void> {
  await serveOrderRejectingStatus(page);
  await page.route("**/orders/o1/status", (route) =>
    route.fulfill(
      fulfillJson(
        {
          statusCode: 422,
          message: "Too far from the site",
          code,
          distanceMeters: 12_500,
        },
        422,
      ),
    ),
  );
}

async function openActiveAndTapArrived(page: Page): Promise<void> {
  await signInAsDriver(page);
  await page.getByTestId("order-card-o1").click();
  await expect(page.getByText("Active order", { exact: true })).toBeVisible();
  await swipeNextStep(page, "Arrived at Pickup");
  // El botón descansa 1,5 s tras el toque: se espera a que vuelva a estar
  // habilitado para que cada captura salga siempre con el mismo estado.
  await expect(
    page.getByRole("button", { name: /Start Loading|Arrived at Pickup/ }),
  ).toBeEnabled();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

test.describe("offline queue", () => {
  test.beforeEach(async ({ page }) => {
    await serveOrderWithoutSignalOnStatus(page);
  });

  test("keeps the change on the phone and shows Pending sync", async ({
    page,
  }) => {
    await signInAsDriver(page);
    await page.getByTestId("order-card-o1").click();
    await expect(page.getByText("Active order", { exact: true })).toBeVisible();

    await swipeNextStep(page, "Arrived at Pickup");

    await expect(
      page.getByRole("button", { name: "Start Loading" }),
    ).toBeVisible();
    await expect(page.getByLabel("Pending sync, 1 change")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

for (const vp of viewports) {
  test.describe(`offline queue states @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("active order with Pending sync and the time of the tap", async ({
      page,
    }) => {
      await serveOrderWithoutSignalOnStatus(page);
      await openActiveAndTapArrived(page);

      await expect(page.getByLabel("Pending sync, 1 change")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `offline-active-pending-${vp.name}.png`,
      );
      await page.getByText("Fatigue status").scrollIntoViewIfNeeded();
      await expect(page.getByText("Today's progress")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `offline-active-progress-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("Home card with Pending sync", async ({ page }) => {
      await serveOrderWithoutSignalOnStatus(page);
      await openActiveAndTapArrived(page);
      await expect(page.getByLabel("Pending sync, 1 change")).toBeVisible();

      await page.getByRole("button", { name: "Back" }).click();

      await expect(page.getByTestId("order-card-o1")).toContainText(
        "Pending sync",
      );
      await expectFullPageScreenshot(
        page,
        `offline-home-pending-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("explains an arrival the back rejects without a location", async ({
      page,
    }) => {
      await serveOrderRejectingArrival(page, "LOCATION_REQUIRED");
      await openActiveAndTapArrived(page);

      await expect(
        page.getByText("Your location is required to confirm the arrival."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Arrived at Pickup" }),
      ).toContainText("Swipe to confirm");
      await expectFullPageScreenshot(
        page,
        `offline-arrival-location-required-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("explains an arrival the back rejects as too far", async ({
      page,
    }) => {
      await serveOrderRejectingArrival(page);
      await openActiveAndTapArrived(page);

      await expect(
        page.getByText(
          "Order TC-2026-00342 was not updated. You're 12.5 km from 42 Boundary Rd, too far from the site.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Arrived at Pickup" }),
      ).toContainText("Swipe to confirm");
      await expectFullPageScreenshot(
        page,
        `offline-arrival-too-far-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("rejection notice with Dismiss", async ({ page }) => {
      await serveOrderRejectingStatus(page);
      await openActiveAndTapArrived(page);

      await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();
      // The change was not saved: the slider is back on the same step, ready
      // to retry, not stuck on "Done".
      await expect(page.getByText("Swipe to confirm")).toBeVisible();
      await expect(page.getByText(/^Done:/)).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `offline-rejection-notice-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("Log out dialog with changes that have not synced", async ({
      page,
    }) => {
      await serveOrderWithoutSignalOnStatus(page);
      await openActiveAndTapArrived(page);
      await expect(page.getByLabel("Pending sync, 1 change")).toBeVisible();
      await page.getByRole("button", { name: "Back" }).click();
      await page.getByRole("tab", { name: /Profile/ }).click();

      // Wait for every profile section, then pin the scroll to the bottom, so
      // what shows behind the dialog does not depend on load timing.
      await expect(page.getByText("Personal info")).toBeVisible();
      await expect(page.getByLabel("Loading your profile")).toHaveCount(0);
      await expect(page.getByLabel("Loading your vehicle")).toHaveCount(0);
      await expect(page.getByLabel("Loading your stats")).toHaveCount(0);
      const scroll = page.getByTestId("profile-scroll");
      await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect
        .poll(() =>
          scroll.evaluate(
            (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
          ),
        )
        .toBeLessThanOrEqual(1);

      await expect(
        page.getByRole("button", { name: "Log out" }),
      ).toBeInViewport();
      await page.getByRole("button", { name: "Log out" }).click();

      await expect(page.getByText("Log out?")).toBeVisible();
      await expect(page.getByText(/1 change hasn't synced yet/)).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `offline-logout-pending-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });
  });
}
