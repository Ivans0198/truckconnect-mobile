import { test, expect, type Page, type Route } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  setWebCamera,
  signInAsDriver,
  viewports,
  palletLines,
} from "./support/app";
import {
  expectScreenChecks,
  hang,
  noSignal,
  pushRoute,
  QUERY_RETRIES_MS,
  triple,
} from "./support/screen-states";
import { swipeNextStep } from "./support/swipe";

const MIN_TARGET = 60;

const atDelivery = {
  id: "o1",
  orderNumber: "TC-2026-00342",
  status: "AT_DELIVERY",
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
  deliveryInstructions: null,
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
      fromStatus: "IN_TRANSIT",
      toStatus: "AT_DELIVERY",
      actorId: driverAccount.id,
      actorRole: "DRIVER",
      notes: null,
      createdAt: "2026-11-27T01:10:00.000Z",
    },
  ],
};

async function openPhotoStep(page: Page, fontScale?: number): Promise<void> {
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    const body = pathname.endsWith(`/orders/${atDelivery.id}`)
      ? atDelivery
      : { items: [atDelivery], total: 1, page: 1, limit: 100, totalPages: 1 };
    return route.fulfill(fulfillJson(body));
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  await signInAsDriver(page, { fontScale });
  await page.getByTestId(`order-card-${atDelivery.id}`).click();
  await swipeNextStep(page, "Complete delivery");
  await expect(
    page.getByRole("heading", { name: "Complete Delivery" }),
  ).toBeVisible();
}

function listOf(order: unknown) {
  return { items: [order], total: 1, page: 1, limit: 100, totalPages: 1 };
}

// Entra al paso 1 sin pasar por la orden activa, que dejaría la orden en la
// caché: así el pedido de la orden sola es el primero y puede fallar.
async function openPodWithOrderFailing(
  page: Page,
  fail: (route: Route) => unknown,
): Promise<void> {
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.endsWith(`/orders/${atDelivery.id}`)) {
      return route.fulfill(fulfillJson(listOf(atDelivery)));
    }
    return fail(route);
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  await signInAsDriver(page);
  await pushRoute(page, `/orders/${atDelivery.id}/pod`);
}

async function expectTargetsAtLeast60(page: Page): Promise<void> {
  const buttons = page.getByRole("button");
  const count = await buttons.count();
  for (let index = 0; index < count; index += 1) {
    const box = await buttons.nth(index).boundingBox();
    if (box === null) continue;
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET);
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`POD photo step @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the camera with its framing, hints and shutter", async ({
      page,
    }) => {
      await openPhotoStep(page);

      await expect(page.getByLabel("Photo, current step")).toBeVisible();
      await expect(page.getByText("Capture the unloaded cargo")).toBeVisible();
      await expect(
        page.getByText("Frame all pallets in the photo"),
      ).toBeVisible();
      await expect(
        page.getByText("Photo will be timestamped and geotagged automatically"),
      ).toBeVisible();
      await expect(
        page.getByText("Tap to capture · Hold steady for best quality"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Flash off" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /gallery/i })).toHaveCount(
        0,
      );
      await expectFullPageScreenshot(page, `pod-camera-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("shows the preview with Retake and Use photo", async ({ page }) => {
      await openPhotoStep(page);

      await page.getByRole("button", { name: "Take photo" }).click();

      await expect(page.getByRole("button", { name: "Retake" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Use photo" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-preview-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);

      await page.getByRole("button", { name: "Retake" }).click();
      await expect(
        page.getByRole("button", { name: "Take photo" }),
      ).toBeVisible();
    });

    test("explains the camera before asking for it", async ({ page }) => {
      await setWebCamera(page, { permission: "undetermined" });
      await openPhotoStep(page);

      await expect(
        page.getByRole("heading", { name: "Camera access" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Continue" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-explanation-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);

      await page.getByRole("button", { name: "Continue" }).click();
      await expect(
        page.getByRole("button", { name: "Take photo" }),
      ).toBeVisible();
    });

    test("tells the driver the camera is turned off", async ({ page }) => {
      await setWebCamera(page, { permission: "denied" });
      await openPhotoStep(page);

      await expect(
        page.getByRole("heading", { name: "Camera is turned off" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Open settings" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-denied-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("toggles the flash button name", async ({ page }) => {
      await openPhotoStep(page);

      await page.getByRole("button", { name: "Flash off" }).click();

      await expect(
        page.getByRole("button", { name: "Flash on" }),
      ).toBeVisible();
    });

    test("shows the camera at 130% font size", async ({ page }) => {
      await openPhotoStep(page, 1.3);

      await expect(page.getByLabel("Photo, current step")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-camera-130-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("shows a skeleton while the order loads", async ({ page }) => {
      await openPodWithOrderFailing(page, hang);

      await expect(
        page.getByRole("progressbar", { name: "Loading this order" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-skeleton-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("says there is no signal when the order cannot load", async ({
      page,
    }) => {
      await openPodWithOrderFailing(page, noSignal);

      await expect(
        page.getByText("Could not load this order. No signal."),
      ).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await expectFullPageScreenshot(page, `pod-offline-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("says the server did not respond and offers Try again", async ({
      page,
    }) => {
      await openPodWithOrderFailing(page, (route) =>
        route.fulfill(fulfillJson({ message: "down" }, 500)),
      );

      await expect(page.getByText(/TruckConnect did not respond/)).toBeVisible({
        timeout: QUERY_RETRIES_MS,
      });
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-server-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("says the order is no longer the driver's on a 404", async ({
      page,
    }) => {
      await openPodWithOrderFailing(page, (route) =>
        route.fulfill(fulfillJson({ message: "gone" }, 404)),
      );

      await expect(
        page.getByText("This order is no longer assigned to you"),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-not-found-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("keeps the order number on one screen with a long text", async ({
      page,
    }) => {
      await page.route("**/orders**", (route) => {
        const { pathname } = new URL(route.request().url());
        const order = {
          ...atDelivery,
          deliveryAddress: triple(atDelivery.deliveryAddress),
        };
        return route.fulfill(
          fulfillJson(
            pathname.endsWith(`/orders/${atDelivery.id}`)
              ? order
              : listOf(order),
          ),
        );
      });
      await page.route("**/tracking/**", (route) =>
        route.fulfill(fulfillJson(null)),
      );
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${atDelivery.id}`).click();
      await swipeNextStep(page, "Complete delivery");

      await expect(page.getByLabel("Photo, current step")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-long-text-${vp.name}.png`);
      await expectScreenChecks(page);
    });
  });
}
