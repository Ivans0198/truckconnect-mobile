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
  waitForHomeLoaded,
  palletLines,
} from "./support/app";
import { expectScreenChecks } from "./support/screen-states";

const POLL_MS = 60_000;
const CANCELLED_NOTICE_MS = 3000;

function order(status: string, cancellationReason: string | null = null) {
  return {
    id: "o1",
    orderNumber: "TC-2026-00029",
    status,
    driverId: driverAccount.id,
    pickupAddress: "42 Boundary Rd",
    pickupSuburb: "Laverton North",
    deliveryAddress: "Woolworths DC",
    deliverySuburb: "Mulgrave",
    pickupWindowStart: "2026-11-27T02:30:00.000Z",
    pickupWindowEnd: "2026-11-27T03:30:00.000Z",
    deliveryWindowStart: null,
    deliveryWindowEnd: null,
    totalPallets: 6,
    cargoLines: palletLines(6),
    totalWeightKg: 2400,
    events: [],
    cancellationReason,
  };
}

function listOf(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 100, totalPages: 1 };
}

// El aviso se va solo a los 3 segundos: la captura necesita que se quede.
async function keepCancelledNoticeOnScreen(page: Page): Promise<void> {
  await page.addInitScript((noticeMs) => {
    const original = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, ms?: number) =>
      ms === noticeMs ? 0 : original(handler, ms)) as typeof window.setTimeout;
  }, CANCELLED_NOTICE_MS);
}

async function openCancelledOrder(
  page: Page,
  reason: string | null,
): Promise<void> {
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill(
      fulfillJson(
        pathname.endsWith("/orders/o1")
          ? order("CANCELLED", reason)
          : listOf([order("EN_ROUTE_PICKUP")]),
      ),
    );
  });
  await signInAsDriver(page);
  await page.getByTestId("order-card-o1").click();
}

test.beforeEach(async ({ page }) => {
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`order notifications @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("cancelled by the office, with the reason", async ({ page }) => {
      await page.clock.setFixedTime(FIXED_NOW);
      await keepCancelledNoticeOnScreen(page);
      await openCancelledOrder(page, "Client cancelled the shipment.");

      await expect(
        page.getByText(
          "TC-2026-00029 was cancelled by the office: Client cancelled the shipment.",
        ),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `order-cancelled-reason-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("cancelled by the office, without a reason", async ({ page }) => {
      await page.clock.setFixedTime(FIXED_NOW);
      await keepCancelledNoticeOnScreen(page);
      await openCancelledOrder(page, null);

      await expect(
        page.getByText("TC-2026-00029 was cancelled by the office", {
          exact: true,
        }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `order-cancelled-no-reason-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("Home shows a new assignment without pulling to refresh", async ({
      page,
    }) => {
      let isAssigned = false;
      await page.clock.install({ time: FIXED_NOW });
      await page.route("**/orders?**", (route) => {
        const isInProgress = new URL(route.request().url()).searchParams.has(
          "status",
        );
        return route.fulfill(
          fulfillJson(
            listOf(isAssigned && !isInProgress ? [order("ASSIGNED")] : []),
          ),
        );
      });
      await page.route("**/notifications**", (route) =>
        route.fulfill(
          fulfillJson(
            listOf(
              isAssigned
                ? [
                    {
                      id: "n1",
                      type: "order_assigned",
                      channel: "IN_APP",
                      title: "New order TC-2026-00029",
                      body: "Open the app to accept.",
                      read: false,
                      metadata: { orderId: "o1" },
                      sentAt: null,
                      createdAt: FIXED_NOW.toISOString(),
                    },
                  ]
                : [],
            ),
          ),
        ),
      );
      await signInAsDriver(page);
      await waitForHomeLoaded(page);
      await expect(page.getByTestId("order-card-o1")).toBeHidden();

      isAssigned = true;
      await page.clock.fastForward(POLL_MS);

      await expect(page.getByTestId("order-card-o1")).toBeVisible();
      await page.clock.setFixedTime(FIXED_NOW);
      await waitForHomeLoaded(page);
      await expectFullPageScreenshot(
        page,
        `home-new-assignment-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });
  });
}
