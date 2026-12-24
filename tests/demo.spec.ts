/**
 * La marca DEMO del build demo (#173). Este archivo corre solo en el proyecto
 * `demo` de playwright.config.ts, que sirve Expo web con EXPO_PUBLIC_DEMO=1 en
 * otro puerto. Los demás proyectos siguen sin la variable y no ven la marca.
 */
import { test, expect, type Page } from "@playwright/test";

import {
  DRIVER_EMAIL,
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  viewports,
  palletLines,
} from "./support/app";
import { DEMO_URL } from "./support/demo";

const HOUR_MS = 3_600_000;
const NINE_AM = Date.parse("2026-11-26T22:00:00.000Z");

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

const demoViewports = [
  ...viewports,
  { name: "iphone-375", width: 375, height: 812 },
] as const;

async function serveOrders(page: Page): Promise<void> {
  await page.route("**/orders**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(`/orders/${assigned.id}`)) {
      return route.fulfill(fulfillJson(assigned));
    }
    const items = url.searchParams.has("status") ? [] : [assigned];
    return route.fulfill(
      fulfillJson({ items, total: items.length, page: 1, limit: 100 }),
    );
  });
}

async function signIn(page: Page): Promise<void> {
  await page.goto(DEMO_URL);
  await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("secret");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("tab", { name: /Home/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of demoViewports) {
  test.describe(`demo badge @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("sign-in", async ({ page }) => {
      await page.goto(DEMO_URL);
      await page.getByText("Welcome back").waitFor();

      await expect(page.getByText("DEMO", { exact: true })).toHaveCount(1);
      await expectFullPageScreenshot(page, `demo-sign-in-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("home", async ({ page }) => {
      await serveOrders(page);
      await signIn(page);
      await page.getByTestId("day-card").waitFor();
      await page.getByRole("progressbar").waitFor({ state: "detached" });

      await expect(page.getByText("DEMO", { exact: true })).toHaveCount(1);
      await expectFullPageScreenshot(page, `demo-home-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("order detail", async ({ page }) => {
      await serveOrders(page);
      await signIn(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();
      await expect(page.getByText("Assigned order")).toBeVisible();

      await expect(page.getByText("DEMO", { exact: true })).toHaveCount(1);
      await expectFullPageScreenshot(page, `demo-order-detail-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("reject modal", async ({ page }) => {
      await serveOrders(page);
      await signIn(page);
      await page.getByTestId(`order-card-${assigned.id}`).click();
      await page.getByRole("button", { name: "Reject order" }).click();
      await page.getByRole("radio", { name: "Other" }).click();

      await expect(page.getByText("DEMO", { exact: true })).toHaveCount(1);
      await expectFullPageScreenshot(page, `demo-reject-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("does not block the touches underneath", async ({ page }) => {
      await serveOrders(page);
      await signIn(page);
      const badge = page.getByTestId("demo-badge");
      await expect(badge).toHaveCSS("pointer-events", "none");
      const box = await badge.boundingBox();
      expect(box).not.toBeNull();
      // El punto central de la marca cae sobre lo que hay debajo.
      const topmostIsBadge = await page.evaluate(
        ({ x, y }) =>
          document
            .elementFromPoint(x, y)
            ?.closest("[data-testid=demo-badge]") !== null,
        { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
      );
      expect(topmostIsBadge).toBe(false);
    });
  });
}
