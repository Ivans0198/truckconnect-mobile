import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectElementScreenshot,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  setWebTracking,
  signInAsDriver,
  standAtSite,
  viewports,
  palletLines,
} from "./support/app";
import { mockEvidence } from "./support/evidence";
import {
  expectScreenChecks,
  hang,
  noSignal,
  QUERY_RETRIES_MS,
  triple,
} from "./support/screen-states";
import { swipeNextStep } from "./support/swipe";

const MIN_TARGET = 60;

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
    maxHeightM: 1.8,
    totalWeightKg: 2400,
    description: "Packaged groceries, chilled and ambient",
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

const eta = {
  source: "directions",
  etaMinutes: 12,
  etaAt: "2026-11-27T01:47:00.000Z",
  distanceRemainingKm: 28.4,
  currentSpeed: 62,
  lastUpdateAt: "2026-11-27T01:34:00.000Z",
};

function statusEvent(
  id: string,
  fromStatus: string,
  toStatus: string,
  createdAt: string,
) {
  return {
    id,
    eventType: "STATUS_CHANGED",
    fromStatus,
    toStatus,
    actorId: driverAccount.id,
    actorRole: "DRIVER",
    notes: null,
    createdAt,
  };
}

// One raw OrderEvent per step done by IN_TRANSIT, createdAt in UTC.
const inTransitEvents = [
  statusEvent("e1", "ASSIGNED", "ACCEPTED", "2026-11-26T21:42:00.000Z"),
  statusEvent("e2", "ACCEPTED", "EN_ROUTE_PICKUP", "2026-11-26T22:05:00.000Z"),
  statusEvent("e3", "EN_ROUTE_PICKUP", "AT_PICKUP", "2026-11-26T22:40:00.000Z"),
  statusEvent("e4", "AT_PICKUP", "LOADING", "2026-11-26T22:50:00.000Z"),
  statusEvent("e5", "LOADING", "IN_TRANSIT", "2026-11-26T23:20:00.000Z"),
];

function page1(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 100, totalPages: 1 };
}

async function serveOrder(
  page: Page,
  order: ReturnType<typeof activeOrder>,
  withEta: boolean,
): Promise<void> {
  await standAtSite(
    page,
    order.status === "IN_TRANSIT"
      ? { lat: order.deliveryLat, lng: order.deliveryLng }
      : { lat: order.pickupLat, lng: order.pickupLng },
  );
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith(`/orders/${order.id}`)) {
      return route.fulfill(fulfillJson(order));
    }
    return route.fulfill(fulfillJson(page1([order])));
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(withEta ? eta : null)),
  );
  await mockEvidence(page);
}

async function openActive(page: Page, id: string): Promise<void> {
  await signInAsDriver(page);
  await page.getByTestId(`order-card-${id}`).click();
  await expect(page.getByText("Active order", { exact: true })).toBeVisible();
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
  test.describe(`active order @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("en route to pickup", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      await expect(page.getByTestId("trip-status-card")).toContainText(
        "En route to pickup",
      );
      await expect(page.getByText("to 42 Boundary Rd")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Arrived at Pickup" }),
      ).toBeVisible();
      await expect(page.getByText("Pick up at")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-en-route-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("test mode notice when the location check is off", async ({
      page,
    }) => {
      await page.route("**/auth/me", (route) =>
        route.fulfill(
          fulfillJson({ ...driverAccount, skipLocationCheck: true }),
        ),
      );
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      await expect(
        page.getByText("Test mode: location check is off"),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-test-mode-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("in transit with an ETA", async ({ page }) => {
      await serveOrder(page, activeOrder("IN_TRANSIT"), true);
      await openActive(page, "o1");

      await expect(page.getByText("12 min", { exact: true })).toBeVisible();
      await expect(page.getByText("28.4 km left")).toBeVisible();
      await expect(page.getByText("ETA 12:47 PM")).toBeVisible();
      await expect(page.getByText("Drop off at")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Navigate to delivery" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-in-transit-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("progress and fatigue below the fold", async ({ page }) => {
      await serveOrder(
        page,
        activeOrder("IN_TRANSIT", { events: inTransitEvents }),
        true,
      );
      await openActive(page, "o1");

      await page.getByText("Fatigue status").scrollIntoViewIfNeeded();
      await expect(page.getByText("Today's progress")).toBeVisible();
      await expect(
        page.getByLabel("Left for pickup, done at 9:05 AM"),
      ).toBeVisible();
      await expect(page.getByText("Fatigue status")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-bottom-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("fatigue card when the day was never closed", async ({ page }) => {
      await page.route("**/fatigue/status", (route) =>
        route.fulfill(
          fulfillJson({
            state: "working",
            driverId: driverAccount.id,
            hoursWorked: 59.35,
            breakMinutes: 45,
            dayStartedAt: new Date(
              FIXED_NOW.getTime() - 59.35 * 3_600_000,
            ).toISOString(),
            lastBreakEndAt: null,
            nextBreakDueAt: null,
            hoursRemaining: 0,
          }),
        ),
      );
      await serveOrder(
        page,
        activeOrder("IN_TRANSIT", { events: inTransitEvents }),
        true,
      );
      await openActive(page, "o1");

      await page.getByText("Fatigue status").scrollIntoViewIfNeeded();
      await expect(page.getByText("Day not closed")).toBeVisible();
      await expect(page.getByText(/of 12h/)).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `active-order-day-not-closed-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("cargo card below the stop, summary pinned on top", async ({
      page,
    }) => {
      await serveOrder(page, activeOrder("IN_TRANSIT"), true);
      await openActive(page, "o1");

      await expect(page.getByTestId("cargo-summary")).toContainText(
        "6 pallets · 2,400 kg · Tail-lift",
      );
      await page
        .getByText("Packaged groceries, chilled and ambient")
        .scrollIntoViewIfNeeded();
      await expect(page.getByTestId("cargo-summary")).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `active-order-cargo-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
    });

    test("keeps the summary in view after scrolling to the end", async ({
      page,
    }) => {
      await serveOrder(page, activeOrder("IN_TRANSIT"), false);
      await openActive(page, "o1");

      await page.getByText("Fatigue status").scrollIntoViewIfNeeded();

      await expect(page.getByTestId("cargo-summary")).toBeInViewport();
    });

    test("keeps the time window on one line", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      const windowValue = page
        .getByText("Window", { exact: true })
        .locator("xpath=following-sibling::*[1]");
      await expect(windowValue).toBeVisible();
      const box = await windowValue.boundingBox();
      expect(box).not.toBeNull();
      // Una sola línea: el alto no pasa de una línea de texto.
      expect(box?.height ?? 0).toBeLessThan(28);
    });

    test("shows the tracking strip while the location is followed", async ({
      page,
    }) => {
      await setWebTracking(page, { following: true, permission: "granted" });
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      await expect(page.getByText("TruckConnect tracking")).toBeVisible();
      await expect(page.getByText("Order TC-2026-00342")).toBeVisible();
      await expect(page.getByText("Location isn't being shared")).toBeHidden();
      await expectFullPageScreenshot(
        page,
        `active-order-tracking-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("shows the notice when the location permission is denied", async ({
      page,
    }) => {
      await setWebTracking(page, { following: false, permission: "denied" });
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      await expect(page.getByText("Location isn't being shared")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Open settings" }),
      ).toBeVisible();
      await expect(page.getByText("TruckConnect tracking")).toBeHidden();
      await expectFullPageScreenshot(
        page,
        `active-order-location-denied-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    for (const [slug, position, reason] of [
      [
        "far",
        { lat: -37.9124, lng: 144.78 },
        "You're 12.5 km from 42 Boundary Rd",
      ],
      ["no-location", null, "Turn on location to confirm your arrival"],
    ] as const) {
      test(`arrival slider disabled, ${slug}`, async ({ page }) => {
        // Se fija antes de serveOrder, que no la pisa: null es sin posición.
        await setWebTracking(page, {
          following: false,
          permission: "granted",
          position,
        });
        await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
        await openActive(page, "o1");

        await expect(page.getByText(reason)).toBeVisible();
        const control = page.getByRole("button", { name: "Arrived at Pickup" });
        await expect(control).toBeDisabled();
        await expectFullPageScreenshot(
          page,
          `active-order-arrival-${slug}-${vp.name}.png`,
        );
        await expectNoAxeViolations(page);
        await expectTargetsAtLeast60(page);
      });
    }

    test("asks for the location before the arrival", async ({ page }) => {
      await setWebTracking(page, {
        following: false,
        permission: "undetermined",
      });
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      await expect(
        page.getByRole("button", { name: "Continue" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Arrived at Pickup" }),
      ).toBeDisabled();
      await expectFullPageScreenshot(
        page,
        `active-order-location-ask-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("next step slider at rest, a tap does not advance", async ({
      page,
    }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");

      const control = page.getByRole("button", { name: "Arrived at Pickup" });
      await expect(control).toContainText("Swipe to confirm");
      await expectElementScreenshot(
        control,
        `next-step-slider-rest-${vp.name}.png`,
      );

      await control.click();
      await expect(page.getByText(/^Done:/)).toHaveCount(0);
      await expect(control).toBeVisible();
    });

    test("next step slider confirmation state", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await openActive(page, "o1");
      // El back acepta el cambio: sin esto la cola recibiría la lista de
      // órdenes como respuesta y rechazaría el paso.
      await page.route("**/orders/o1/status", (route) =>
        route.fulfill(fulfillJson(activeOrder("AT_PICKUP"))),
      );
      // La confirmación dura NEXT_STEP_LOCK_MS (1500 ms) y no debe irse a
      // mitad de la captura: ese único timer se alarga, el resto corre igual.
      await page.evaluate(() => {
        const original = window.setTimeout;
        window.setTimeout = ((handler: TimerHandler, ms?: number) =>
          original(handler, ms === 1500 ? 600_000 : ms)) as typeof setTimeout;
      });
      await swipeNextStep(page, "Arrived at Pickup");

      const control = page.getByTestId("next-step-track");
      await expect(control.getByText("Done: Arrived at Pickup")).toBeVisible();
      await expectElementScreenshot(
        control,
        `next-step-slider-done-${vp.name}.png`,
      );
    });

    for (const [status, slug] of [
      ["AT_PICKUP", "at-pickup"],
      ["LOADING", "loading"],
    ] as const) {
      test(`at the pickup site, ${slug}`, async ({ page }) => {
        await serveOrder(page, activeOrder(status), true);
        await openActive(page, "o1");

        const card = page.getByTestId("trip-status-card");
        await expect(card).toContainText("At the pickup site");
        await expect(card).not.toContainText("km left");
        await expect(
          page.getByRole("button", { name: "Navigate to pickup" }),
        ).toHaveCount(0);
        await expectFullPageScreenshot(
          page,
          `active-order-${slug}-${vp.name}.png`,
        );
        await expectNoAxeViolations(page);
        await expectTargetsAtLeast60(page);
      });
    }

    test("at delivery with Complete delivery", async ({ page }) => {
      await serveOrder(page, activeOrder("AT_DELIVERY"), false);
      await openActive(page, "o1");

      await expect(page.getByTestId("trip-status-card")).toContainText(
        "At the delivery site",
      );
      await expect(
        page.getByRole("button", { name: "Complete delivery" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Navigate to delivery" }),
      ).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `active-order-at-delivery-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);

      await swipeNextStep(page, "Complete delivery");
      await expect(
        page.getByRole("heading", { name: "Complete Delivery" }),
      ).toBeVisible();
      await expect(page.getByText("TC-2026-00342").last()).toBeVisible();
      await expect(page.getByLabel("Photo, current step")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-photo-step-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);

      await page.getByRole("button", { name: "Close" }).click();
      await expect(page.getByText("Discard this delivery?")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-discard-dialog-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);

      await page.getByRole("button", { name: "Keep editing" }).click();
      await expect(page.getByText("Discard this delivery?")).toBeHidden();
    });

    test("POD flow on an order that is not at delivery", async ({ page }) => {
      await serveOrder(page, activeOrder("IN_TRANSIT"), false);
      await openActive(page, "o1");

      await page.evaluate(() => {
        window.history.pushState({}, "", "/orders/o1/pod");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      await expect(
        page.getByRole("heading", { name: "Proof of delivery" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back to the order" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `pod-not-at-delivery-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("loading skeleton", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await page.route("**/orders/o1", hang);
      await signInAsDriver(page);
      await page.getByTestId("order-card-o1").click();

      await expect(
        page.getByRole("progressbar", { name: "Loading this order" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-skeleton-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("error: no signal", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await page.route("**/orders/o1", noSignal);
      await signInAsDriver(page);
      await page.getByTestId("order-card-o1").click();

      await expect(
        page.getByText("Could not load this order. No signal."),
      ).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await expectFullPageScreenshot(
        page,
        `active-order-offline-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("error: the server did not respond", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await page.route("**/orders/o1", (route) =>
        route.fulfill(fulfillJson({ message: "down" }, 500)),
      );
      await signInAsDriver(page);
      await page.getByTestId("order-card-o1").click();

      await expect(page.getByText(/TruckConnect did not respond/)).toBeVisible({
        timeout: QUERY_RETRIES_MS,
      });
      await expectFullPageScreenshot(
        page,
        `active-order-server-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("not found: the order is no longer the driver's", async ({ page }) => {
      await serveOrder(page, activeOrder("EN_ROUTE_PICKUP"), false);
      await page.route("**/orders/o1", (route) =>
        route.fulfill(fulfillJson({ message: "gone" }, 404)),
      );
      await signInAsDriver(page);
      await page.getByTestId("order-card-o1").click();

      await expect(
        page.getByText("This order is no longer assigned to you"),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `active-order-not-found-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("in transit at 130% font size", async ({ page }) => {
      await serveOrder(page, activeOrder("IN_TRANSIT"), true);
      await signInAsDriver(page, { fontScale: 1.3 });
      await page.getByTestId("order-card-o1").click();

      await expect(page.getByTestId("trip-status-card")).toBeVisible();
      await expectFullPageScreenshot(page, `active-order-130-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });

    test("texts three times longer", async ({ page }) => {
      await serveOrder(
        page,
        activeOrder("EN_ROUTE_PICKUP", {
          pickupAddress: triple("42 Boundary Rd"),
          pickupSuburb: triple("Laverton North"),
        }),
        false,
      );
      await openActive(page, "o1");

      await expectFullPageScreenshot(
        page,
        `active-order-long-text-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });
  });
}
