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

const HOUR_MS = 3_600_000;
// 9:00 AM en Melbourne del día fijo.
const NINE_AM = Date.parse("2026-11-26T22:00:00.000Z");
const MIN_TARGET = 60;
// La query reintenta antes de rendirse: el error tarda en aparecer.
const QUERY_RETRIES_MS = 30_000;

function order(
  id: string,
  hours: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    orderNumber: `TC-${id}`,
    status: "ASSIGNED",
    driverId: driverAccount.id,
    pickupAddress: "42 Boundary Rd",
    pickupSuburb: "Laverton North",
    deliveryAddress: "Woolworths DC",
    deliverySuburb: "Mulgrave",
    pickupWindowStart: new Date(NINE_AM + hours * HOUR_MS).toISOString(),
    pickupWindowEnd: new Date(NINE_AM + (hours + 1) * HOUR_MS).toISOString(),
    deliveryWindowStart: null,
    deliveryWindowEnd: null,
    totalPallets: 6,
    totalWeightKg: 2400,
    events: [],
    ...overrides,
  };
}

const threeOrders = [
  order("o1", 0),
  order("o2", 3, { pickupSuburb: "Truganina", deliverySuburb: "Box Hill" }),
  order("o3", 6, { pickupSuburb: "Footscray", deliverySuburb: "Dandenong" }),
];

function page1(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 100, totalPages: 1 };
}

async function serveOrders(
  page: Page,
  today: unknown[],
  inProgress: unknown[] = [],
): Promise<void> {
  await page.route("**/orders?**", (route) => {
    const isInProgress = new URL(route.request().url()).searchParams.has(
      "status",
    );
    return route.fulfill(fulfillJson(page1(isInProgress ? inProgress : today)));
  });
}

async function serveDay(
  page: Page,
  state: "off_duty" | "working",
): Promise<void> {
  const status = {
    state,
    driverId: driverAccount.id,
    hoursWorked: state === "working" ? 1 : 0,
    breakMinutes: 0,
    dayStartedAt: null,
    lastBreakEndAt: null,
    nextBreakDueAt: null,
    hoursRemaining: 12,
  };
  await page.route("**/fatigue/**", (route) => {
    const url = route.request().url();
    if (url.includes("/fatigue/status")) {
      return route.fulfill(fulfillJson(status));
    }
    if (url.includes("/fatigue/week-summary")) {
      return route.fulfill(
        fulfillJson({ totalHoursWorked: 0, remainingHours: 72, byDay: [] }),
      );
    }
    return route.fulfill(fulfillJson([]));
  });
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
  test.describe(`home orders @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("ready to start", async ({ page }) => {
      await serveDay(page, "off_duty");
      await serveOrders(page, threeOrders);
      await signInAsDriver(page);

      await expect(page.getByText("Ready to start")).toBeVisible();
      await expect(page.getByText("3 orders today")).toBeVisible();
      await expect(
        page.getByText("First pickup at 9:00 AM in Laverton North"),
      ).toBeVisible();
      await expect(page.getByText("Next up")).toBeVisible();
      await expectFullPageScreenshot(page, `home-ready-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("notice of a report the back rejected, above Report incident", async ({
      page,
    }) => {
      await serveDay(page, "working");
      await serveOrders(page, threeOrders);
      // A report waiting in the queue; the back refuses it, so it comes back as
      // a draft with its notice.
      await page.addInitScript(
        ({ key, value }) => localStorage.setItem(key, value),
        {
          key: "offline-queue.json",
          value: JSON.stringify({
            state: {
              actions: [
                {
                  id: "queued-1",
                  kind: "incident",
                  driverId: driverAccount.id,
                  createdAt: "2026-11-27T01:20:00.000Z",
                  attempts: 0,
                  orderId: null,
                  body: {
                    title: "Gate locked at Braeside",
                    reason: "SITE_ACCESS_DENIED",
                    description: "Nobody answering at the gate.",
                  },
                  files: [],
                },
              ],
            },
            version: 0,
          }),
        },
      );
      await page.route("**/incidents", (route) =>
        route.request().method() === "POST"
          ? route.fulfill(
              fulfillJson(
                {
                  statusCode: 403,
                  message: "The order is no longer yours.",
                  error: "Forbidden",
                },
                403,
              ),
            )
          : route.fallback(),
      );
      await signInAsDriver(page);

      await expect(page.getByText(/was not accepted/)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Open report" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `home-rejected-report-${vp.name}.png`,
        {
          fullPage: false,
        },
      );
      await expectNoAxeViolations(page);
    });

    test("no orders, with Start Day", async ({ page }) => {
      await serveDay(page, "off_duty");
      await serveOrders(page, []);
      await signInAsDriver(page);

      await expect(page.getByText("No orders today")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Start Day" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `home-no-orders-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("day started with an order in progress", async ({ page }) => {
      await serveDay(page, "working");
      await serveOrders(page, [
        order("o1", 0, { status: "AT_PICKUP" }),
        order("o2", 3),
      ]);
      await signInAsDriver(page);

      await expect(
        page.getByRole("button", { name: "Open active order" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `home-in-progress-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("day started and nothing assigned", async ({ page }) => {
      await serveDay(page, "working");
      await serveOrders(page, []);
      await signInAsDriver(page);

      await expect(
        page.getByText("No orders assigned right now."),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Start Day" })).toHaveCount(
        0,
      );
      await expectFullPageScreenshot(page, `home-empty-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("error with Try again", async ({ page }) => {
      await serveDay(page, "working");
      await page.route("**/orders?**", (route) =>
        route.fulfill(fulfillJson({ message: "down" }, 500)),
      );
      await signInAsDriver(page);

      await expect(page.getByText(/Could not load your orders/)).toBeVisible({
        timeout: QUERY_RETRIES_MS,
      });
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `home-error-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });
  });
}
