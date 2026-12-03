import { test, expect, type Page } from "@playwright/test";

import { expectDriverErgonomics } from "./support/ergonomics";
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

const QUEUE_KEY = "offline-queue.json";

// A report saved without a connection, as the phone stored it.
function queuedReport() {
  return {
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
  };
}

async function seedQueue(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    {
      key: QUEUE_KEY,
      value: JSON.stringify({
        state: { actions: [queuedReport()] },
        version: 0,
      }),
    },
  );
}

const DRAFTS_KEY = "incident-drafts.json";

// A report the back sent back, as the phone stored it: one that expires a day
// after the fixed clock, so its row reads "Deleted in 1 day".
function rejectedDraft() {
  return {
    id: "rejected-1",
    driverId: driverAccount.id,
    form: {
      title: "Dock door jammed",
      reason: "EQUIPMENT_FAILURE",
      reasonOther: "",
      description: "The roller door would not open.",
      orderId: null,
    },
    evidence: [],
    rejectedAt: "2026-11-13T01:35:00.000Z",
    expiresAt: "2026-11-28T01:35:00.000Z",
    message: "The order is no longer yours.",
  };
}

async function seedDraft(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    {
      key: DRAFTS_KEY,
      value: JSON.stringify({
        state: { drafts: { "rejected-1": rejectedDraft() } },
        version: 0,
      }),
    },
  );
}

async function openMyIncidents(page: Page, fontScale?: number): Promise<void> {
  await signInAsDriver(page, { fontScale });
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
      await expectDriverErgonomics(page);
    });

    test("lists the reports with a redacted one and an Other reason", async ({
      page,
    }) => {
      await serveIncidents(page, reports);
      await openMyIncidents(page);

      await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
      await expect(page.getByText("Flat tyre on the Monash")).toBeVisible();
      await expect(page.getByText("Dock door jammed")).toBeVisible();
      await expect(page.getByText("Details cleared")).toBeVisible();
      await expect(page.getByText("27 Nov 2026")).toBeVisible();
      await expect(page.getByText("31 Oct 2026")).toBeVisible();
      await expectFullPageScreenshot(page, `my-incidents-list-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("shows a report waiting for signal above the ones of the office", async ({
      page,
    }) => {
      await seedQueue(page);
      // The queue keeps trying: the server stays down so the row stays put.
      await page.route("**/incidents**", (route) => {
        if (route.request().resourceType() === "document") {
          return route.fallback();
        }
        if (route.request().method() === "POST") {
          return route.fulfill(fulfillJson({}, 503));
        }
        return route.fulfill(
          fulfillJson({
            items: reports,
            total: reports.length,
            page: 1,
            limit: 20,
            totalPages: 1,
          }),
        );
      });
      await openMyIncidents(page);

      await expect(page.getByText("Pending sync")).toBeVisible();
      await expect(page.getByText("Gate locked at Braeside")).toBeVisible();
      await expect(page.getByText("27 Nov 2026, 12:20 PM")).toBeVisible();
      await expect(page.getByText("Flat tyre on the Monash")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `my-incidents-pending-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("shows the notice and the Not sent rows above the rest", async ({
      page,
    }) => {
      await seedDraft(page);
      await seedQueue(page);
      // The back refuses the queued report: it comes back as a draft.
      await page.route("**/incidents**", (route) => {
        if (route.request().resourceType() === "document") {
          return route.fallback();
        }
        if (route.request().method() === "POST") {
          return route.fulfill(
            fulfillJson(
              {
                statusCode: 403,
                message: "The order is no longer yours.",
                error: "Forbidden",
              },
              403,
            ),
          );
        }
        return route.fulfill(
          fulfillJson({
            items: reports,
            total: reports.length,
            page: 1,
            limit: 20,
            totalPages: 1,
          }),
        );
      });
      await openMyIncidents(page);

      // Home stays mounted under the tab: the visible notice is the last one.
      await expect(page.getByText(/was not accepted/).last()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Open report" }).last(),
      ).toBeVisible();
      await expect(
        page.getByText("Deleted in 1 day", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("Deleted in 15 days", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Not sent", { exact: true })).toHaveCount(2);
      await expectFullPageScreenshot(
        page,
        `my-incidents-not-sent-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("shows the neutral label for a status and a reason the contract does not declare", async ({
      page,
    }) => {
      await serveIncidents(page, [
        incident({
          id: "inc-x",
          status: "ESCALATED",
          reason: "SOMETHING_NEW",
          title: "Strange one",
        }),
      ]);
      await openMyIncidents(page);

      await expect(page.getByText("Strange one")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `my-incidents-unknown-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("fits at 130% letter size", async ({ page }) => {
      await serveIncidents(page, reports);
      await openMyIncidents(page, 1.3);

      await expect(page.getByText("Flat tyre on the Monash")).toBeVisible();
      await expectFullPageScreenshot(page, `my-incidents-130-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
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
      await expectDriverErgonomics(page);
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
      await expectDriverErgonomics(page);
    });

    test("shows the loading skeleton before the first page arrives", async ({
      page,
    }) => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/incidents**", async (route) => {
        await gate;
        await route.fulfill(
          fulfillJson({
            items: [],
            total: 0,
            page: 1,
            limit: 20,
            totalPages: 1,
          }),
        );
      });
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      const row = page.getByRole("button", { name: "My incidents" });
      await row.scrollIntoViewIfNeeded();
      await row.click();

      await expect(page.getByLabel("Loading your reports")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `my-incidents-loading-${vp.name}.png`,
        { fullPage: false },
      );
      release();
    });

    test("keeps the loaded rows and offers Try again when page 2 fails", async ({
      page,
    }) => {
      await page.route("**/incidents**", (route) => {
        const requested = new URL(route.request().url()).searchParams.get(
          "page",
        );
        if (requested === "2") {
          return route.fulfill(fulfillJson({ message: "boom" }, 500));
        }
        return route.fulfill(
          fulfillJson({
            items: reports,
            total: 25,
            page: 1,
            limit: 20,
            totalPages: 2,
          }),
        );
      });
      await openMyIncidents(page);

      const retry = page.getByRole("button", { name: "Try again" });
      await expect(retry).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await retry.scrollIntoViewIfNeeded();
      await expect(page.getByText("Flat tyre on the Monash")).toBeAttached();
      await expectFullPageScreenshot(
        page,
        `my-incidents-page-error-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });
  });
}

test.describe("my incidents with long texts @ 360x800", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("wraps titles and reasons three times longer than expected", async ({
    page,
  }) => {
    const longTitle =
      "Gate locked at the Braeside depot on Governor Road and nobody answered the intercom";
    await serveIncidents(page, [
      incident({
        id: "inc-long",
        reason: "OTHER",
        reasonOther:
          "The roller door at Unit 14B, 1280 Princes Highway would not open",
        title: `${longTitle} ${longTitle}`,
      }),
    ]);
    await openMyIncidents(page);

    await expect(page.getByText(/Gate locked at the Braeside/)).toBeVisible();
    await expectFullPageScreenshot(page, "my-incidents-long-text-360x800.png", {
      fullPage: false,
    });
    await expectNoAxeViolations(page);
    await expectDriverErgonomics(page);
  });
});
