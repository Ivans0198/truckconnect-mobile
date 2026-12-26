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
  palletLines,
} from "./support/app";
import {
  expectScreenChecks,
  hang,
  noSignal,
  QUERY_RETRIES_MS,
  triple,
} from "./support/screen-states";

const HOUR_MS = 3_600_000;
// 9:00 AM en Melbourne del día fijo; el pickup del test es 4 horas después,
// a las 1:00 PM, así que a las 12:35 PM faltan 25 minutos.
const NINE_AM = Date.parse("2026-11-26T22:00:00.000Z");
const MIN_TARGET = 60;

const assigned = {
  id: "o1",
  orderNumber: "TC-2026-00342",
  status: "ASSIGNED",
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
  pickupWindowStart: new Date(NINE_AM + 4 * HOUR_MS).toISOString(),
  pickupWindowEnd: new Date(NINE_AM + 5 * HOUR_MS).toISOString(),
  deliveryWindowStart: new Date(NINE_AM + 6 * HOUR_MS).toISOString(),
  deliveryWindowEnd: new Date(NINE_AM + 7 * HOUR_MS).toISOString(),
  totalPallets: 6,
  cargoLines: palletLines(6),
  totalSpaces: 6,
  maxHeightM: 1.4,
  totalWeightKg: 2400,
  description: "Packaged retail goods",
  requiresTailLift: true,
  externalReference: "PC-89734",
  driverPayoutCents: 33_600,
  estimatedDistanceKm: 42.8,
  events: [],
};

const inProgress = { ...assigned, id: "o2", status: "AT_PICKUP" };

function page1(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 100, totalPages: 1 };
}

async function serveOrders(
  page: Page,
  options: { others?: unknown[]; order?: unknown } = {},
): Promise<void> {
  await page.route("**/orders**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(`/orders/${assigned.id}`)) {
      return route.fulfill(fulfillJson(options.order ?? assigned));
    }
    const isInProgress = url.searchParams.has("status");
    return route.fulfill(
      fulfillJson(
        page1(
          isInProgress ? (options.others ?? []) : [options.order ?? assigned],
        ),
      ),
    );
  });
}

async function serveFatigue(page: Page, hoursRemaining: number): Promise<void> {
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
          hoursRemaining,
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

async function openDetail(page: Page): Promise<void> {
  await signInAsDriver(page);
  await page.getByTestId(`order-card-${assigned.id}`).click();
  await expect(page.getByText("Assigned order")).toBeVisible();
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
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`order detail @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("available", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await openDetail(page);

      await expect(page.getByText("Pickup in 25 min")).toBeVisible();
      await expect(page.getByText("42.8 km")).toBeVisible();
      await expect(page.getByText("0412 555 901")).toBeVisible();
      await expect(page.getByText("Contact: Mark")).toBeVisible();
      await expect(page.getByText("$336.00")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Accept & Start/ }),
      ).toBeEnabled();
      await expectFullPageScreenshot(
        page,
        `order-detail-available-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("cargo, tail-lift, reference and earnings below the fold", async ({
      page,
    }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await openDetail(page);

      await page.getByText("Your earnings").scrollIntoViewIfNeeded();
      await expect(page.getByText("Cargo")).toBeVisible();
      await expect(page.getByText("Tail-lift required")).toBeVisible();
      await expect(page.getByText("Ref: PC-89734")).toBeVisible();
      await expect(page.getByText("$336.00")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `order-detail-bottom-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("mixed cargo in m3, items and loose kg, with no pallets", async ({
      page,
    }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page, {
        order: {
          ...assigned,
          totalPallets: 0,
          totalSpaces: 0,
          cargoLines: [
            {
              id: "l1",
              unit: "CUBIC_METRE",
              quantity: 2.5,
              spaces: null,
              description: null,
            },
            {
              id: "l2",
              unit: "ITEM",
              quantity: 12,
              spaces: null,
              description: null,
            },
            {
              id: "l3",
              unit: "KG",
              quantity: 400,
              spaces: null,
              description: null,
            },
          ],
        },
      });
      await openDetail(page);

      await page.getByText("Your earnings").scrollIntoViewIfNeeded();
      await expect(page.getByText("Volume")).toBeVisible();
      await expect(page.getByText("2.5 m³", { exact: true })).toBeVisible();
      await expect(page.getByText("Loose cargo")).toBeVisible();
      await expect(page.getByText("Pallets")).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `order-detail-mixed-cargo-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("blocked with its reasons", async ({ page }) => {
      await serveFatigue(page, 0);
      await serveOrders(page);
      await openDetail(page);

      await expect(page.getByText("Daily limit reached")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Accept & Start/ }),
      ).toBeDisabled();
      await expectFullPageScreenshot(
        page,
        `order-detail-blocked-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("with another order in progress", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page, { others: [inProgress] });
      await openDetail(page);

      await expect(
        page.getByText("Finish your current order first"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Accept & Start/ }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Reject order" }),
      ).toBeEnabled();
      await expectFullPageScreenshot(page, `order-detail-busy-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("reject modal with Other", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await openDetail(page);

      await page.getByRole("button", { name: "Reject order" }).click();
      await page.getByRole("radio", { name: "Other" }).click();
      await page.getByLabel("Your reason").fill("Truck is in the workshop");

      await expect(page.getByText("24/500")).toBeVisible();
      await expect(page.getByRole("button", { name: "Confirm" })).toBeEnabled();
      await expectFullPageScreenshot(page, `reject-other-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("loading skeleton", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await page.route(`**/orders/${assigned.id}`, hang);
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();

      await expect(
        page.getByRole("progressbar", { name: "Loading this order" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `order-detail-skeleton-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("error: no signal", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await page.route(`**/orders/${assigned.id}`, noSignal);
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();

      await expect(
        page.getByText("Could not load this order. No signal."),
      ).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await expectFullPageScreenshot(
        page,
        `order-detail-offline-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("error: the server did not respond", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await page.route(`**/orders/${assigned.id}`, (route) =>
        route.fulfill(fulfillJson({ message: "down" }, 500)),
      );
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();

      await expect(page.getByText(/TruckConnect did not respond/)).toBeVisible({
        timeout: QUERY_RETRIES_MS,
      });
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `order-detail-server-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("not found: the order is no longer the driver's", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await page.route(`**/orders/${assigned.id}`, (route) =>
        route.fulfill(fulfillJson({ message: "gone" }, 404)),
      );
      await signInAsDriver(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();

      await expect(
        page.getByText("This order is no longer assigned to you"),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(
        0,
      );
      await expectFullPageScreenshot(
        page,
        `order-detail-not-found-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("available at 130% font size", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await signInAsDriver(page, { fontScale: 1.3 });
      await page.getByTestId(`order-card-${assigned.id}`).click();

      await expect(page.getByText("Assigned order")).toBeVisible();
      await expectFullPageScreenshot(page, `order-detail-130-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });

    test("texts three times longer", async ({ page }) => {
      await serveFatigue(page, 6.5);
      await serveOrders(page);
      await page.route(`**/orders/${assigned.id}`, (route) =>
        route.fulfill(
          fulfillJson({
            ...assigned,
            pickupAddress: triple(assigned.pickupAddress),
            deliveryAddress: triple(assigned.deliveryAddress),
            deliveryInstructions: triple("Reception bay 4"),
          }),
        ),
      );
      await openDetail(page);

      await expectFullPageScreenshot(
        page,
        `order-detail-long-text-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });
  });
}
