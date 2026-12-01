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

// La query reintenta antes de rendirse: el error tarda en aparecer.
const QUERY_RETRIES_MS = 30_000;

function incident(overrides: Record<string, unknown>) {
  return {
    id: "inc-1",
    reason: "VEHICLE_BREAKDOWN",
    reasonOther: null,
    status: "OPEN",
    title: "Flat tyre on the Monash",
    description: "Rear left tyre blew out.",
    driver: { id: driverAccount.id, fullName: "Test Driver", phone: null },
    orderId: null,
    orderNumber: null,
    evidence: [],
    reviewerId: null,
    reviewedAt: null,
    solvedAt: null,
    redactedAt: null,
    legalHold: false,
    createdAt: "2026-11-26T22:10:00.000Z",
    updatedAt: "2026-11-26T22:10:00.000Z",
    ...overrides,
  };
}

const reports = [
  incident({ id: "inc-1" }),
  incident({
    id: "inc-2",
    reason: "OTHER",
    reasonOther: "Dock door jammed",
    title: "Door would not open",
    status: "IN_REVIEW",
    createdAt: "2026-11-20T03:00:00.000Z",
  }),
  incident({
    id: "inc-3",
    status: "SOLVED",
    title: null,
    description: null,
    reasonOther: null,
    driver: null,
    redactedAt: "2026-11-25T00:00:00.000Z",
    createdAt: "2026-10-30T13:30:00.000Z",
  }),
];

async function serveIncidents(page: Page, items: unknown[]): Promise<void> {
  await page.route("**/incidents**", (route) =>
    route.fulfill(
      fulfillJson({
        items,
        total: items.length,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    ),
  );
}

async function openMyIncidents(page: Page): Promise<void> {
  await signInAsDriver(page);
  await page.getByRole("tab", { name: /Profile/ }).click();
  const row = page.getByRole("button", { name: "My incidents" });
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await page.getByRole("heading", { name: "My incidents" }).waitFor();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`my incidents @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the My incidents row at the end of the profile", async ({
      page,
    }) => {
      await serveIncidents(page, []);
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      const row = page.getByRole("button", { name: "My incidents" });
      await row.scrollIntoViewIfNeeded();

      await expect(row).toBeVisible();
      // Lo que queda a la vista tras bajar: la captura completa mostraría el inicio.
      await expectFullPageScreenshot(
        page,
        `profile-incidents-row-${vp.name}.png`,
        {
          fullPage: false,
        },
      );
      await expectNoAxeViolations(page);
    });

    test("lists the reports with a redacted one and an Other reason", async ({
      page,
    }) => {
      await serveIncidents(page, reports);
      await openMyIncidents(page);

      await expect(page.getByText("Flat tyre on the Monash")).toBeVisible();
      await expect(page.getByText("Dock door jammed")).toBeVisible();
      await expect(page.getByText("Details cleared")).toBeVisible();
      await expect(page.getByText("27 Nov 2026")).toBeVisible();
      await expect(page.getByText("31 Oct 2026")).toBeVisible();
      await expectFullPageScreenshot(page, `my-incidents-list-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("explains an empty list", async ({ page }) => {
      await serveIncidents(page, []);
      await openMyIncidents(page);

      await expect(page.getByText("No incidents yet")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Report incident" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `my-incidents-empty-${vp.name}.png`,
        {
          fullPage: false,
        },
      );
      await expectNoAxeViolations(page);
    });

    test("shows an error with Try again", async ({ page }) => {
      await page.route("**/incidents**", (route) =>
        route.fulfill(fulfillJson({ message: "boom" }, 500)),
      );
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      const row = page.getByRole("button", { name: "My incidents" });
      await row.scrollIntoViewIfNeeded();
      await row.click();

      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible(
        {
          timeout: QUERY_RETRIES_MS,
        },
      );
      await expectFullPageScreenshot(
        page,
        `my-incidents-error-${vp.name}.png`,
        {
          fullPage: false,
        },
      );
      await expectNoAxeViolations(page);
    });
  });
}
