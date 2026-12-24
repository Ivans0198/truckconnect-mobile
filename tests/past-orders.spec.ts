import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  signInAsDriver,
  viewports,
  palletLines,
} from "./support/app";
import {
  expectScreenChecks,
  hang,
  noSignal,
  QUERY_RETRIES_MS,
} from "./support/screen-states";

function order(id: string, pickupStart: string, overrides = {}) {
  return {
    id,
    orderNumber: `TC-${id}`,
    status: "DELIVERED",
    driverId: driverAccount.id,
    pickupAddress: "42 Boundary Rd",
    pickupSuburb: "Laverton North",
    deliveryAddress: "Woolworths DC",
    deliverySuburb: "Mulgrave",
    pickupWindowStart: pickupStart,
    pickupWindowEnd: pickupStart,
    deliveryWindowStart: null,
    deliveryWindowEnd: null,
    totalPallets: 6,
    cargoLines: palletLines(6),
    totalWeightKg: 2400,
    driverPayoutCents: 33600,
    events: [],
    ...overrides,
  };
}

const pastOrders = [
  order("d1", "2026-11-25T22:00:00.000Z"), // 26 Nov, 9:00 AM
  order("c1", "2026-11-25T20:00:00.000Z", {
    status: "CANCELLED",
    pickupSuburb: "Truganina",
    deliverySuburb: "Box Hill",
    driverPayoutCents: 0,
  }),
  order("d2", "2026-11-23T22:00:00.000Z", {
    pickupSuburb: "Footscray",
    deliverySuburb: "Dandenong",
    driverPayoutCents: 12050,
  }),
];

function pageOf(items: unknown[], page = 1, totalPages = 1) {
  return { items, total: items.length, page, limit: 20, totalPages };
}

// Past orders asks for delivered and cancelled orders; Home asks for today's
// and the ones in progress. Only the first is answered with `handler`.
async function servePast(
  page: Page,
  handler: Parameters<Page["route"]>[1],
): Promise<void> {
  await page.route("**/orders?**", (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get("status") === "delivered,cancelled") {
      return handler(route, route.request());
    }
    return route.fulfill(fulfillJson(pageOf([])));
  });
}

async function openPastOrders(page: Page): Promise<void> {
  await signInAsDriver(page);
  const link = page.getByRole("button", { name: "Past orders" });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await page.getByRole("heading", { name: "Past orders" }).waitFor();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`past orders @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("Home links to Past orders below today's list", async ({ page }) => {
      await signInAsDriver(page);
      const link = page.getByRole("button", { name: "Past orders" });
      await link.scrollIntoViewIfNeeded();

      await expect(link).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `past-orders-home-link-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("lists delivered and cancelled orders grouped by day", async ({
      page,
    }) => {
      await servePast(page, (route) =>
        route.fulfill(fulfillJson(pageOf(pastOrders))),
      );
      await openPastOrders(page);

      await expect(page.getByText("Thu, 26 Nov 2026")).toBeVisible();
      await expect(page.getByText("Tue, 24 Nov 2026")).toBeVisible();
      await expect(page.getByText("Cancelled")).toBeVisible();
      await expect(page.getByText("$336.00").first()).toBeVisible();
      await expectFullPageScreenshot(page, `past-orders-list-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });

    test("offers Load more when there are more pages", async ({ page }) => {
      await servePast(page, (route) =>
        route.fulfill(fulfillJson(pageOf(pastOrders, 1, 2))),
      );
      await openPastOrders(page);

      const more = page.getByRole("button", { name: "Load more" });
      await more.scrollIntoViewIfNeeded();
      await expect(more).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `past-orders-load-more-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("empty", async ({ page }) => {
      await servePast(page, (route) => route.fulfill(fulfillJson(pageOf([]))));
      await openPastOrders(page);

      await expect(page.getByText("No past orders")).toBeVisible();
      await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
      await expectFullPageScreenshot(page, `past-orders-empty-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });

    test("loading", async ({ page }) => {
      await servePast(page, hang);
      await openPastOrders(page);

      await expect(page.getByLabel("Loading your past orders")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `past-orders-loading-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("error with Try again", async ({ page }) => {
      test.setTimeout(QUERY_RETRIES_MS * 2);
      await servePast(page, noSignal);
      await openPastOrders(page);

      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible(
        { timeout: QUERY_RETRIES_MS },
      );
      await expectFullPageScreenshot(page, `past-orders-error-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });
  });
}
