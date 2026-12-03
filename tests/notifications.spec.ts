import { test, expect, type Page } from "@playwright/test";

import { expectDriverErgonomics } from "./support/ergonomics";
import {
  FIXED_NOW,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  signInAsDriver,
  waitForHomeLoaded,
  viewports,
} from "./support/app";

type Item = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  sentAt: string;
};

const items: Item[] = [
  {
    id: "n1",
    title: "Order TC-1042 assigned",
    body: "Pickup at Laverton North at 2:30 PM.",
    read: false,
    sentAt: "2026-11-26T22:41:00.000Z",
  },
  {
    id: "n2",
    title: "Public Liability expires soon",
    body: "Renew before 17 Dec 2026 to keep driving.",
    read: false,
    sentAt: "2026-11-26T01:10:00.000Z",
  },
  {
    id: "n3",
    title: "Welcome to TruckConnect",
    body: "Your account is ready.",
    read: true,
    sentAt: "2026-11-12T00:10:00.000Z",
  },
];

function notification(item: Item) {
  return {
    ...item,
    type: item.id === "n-unknown" ? "SOMETHING_NEW" : "COMPLIANCE_EXPIRING",
    channel: "PUSH",
    metadata: null,
    createdAt: item.sentAt,
  };
}

async function serveNotifications(page: Page, list: Item[]): Promise<void> {
  await page.route("**/notifications**", (route) => {
    const unreadOnly =
      new URL(route.request().url()).searchParams.get("unread") === "true";
    const unread = list.filter((item) => !item.read).length;
    return route.fulfill(
      fulfillJson({
        items: unreadOnly ? [] : list.map(notification),
        total: unreadOnly ? unread : list.length,
        page: 1,
        limit: unreadOnly ? 1 : 20,
        totalPages: 1,
      }),
    );
  });
}

// La query reintenta antes de rendirse: el error tarda en aparecer.
const QUERY_RETRIES_MS = 30_000;

const LONG_TEXT =
  "Pickup at Unit 14B, 1280 Princes Highway, Laverton North Victoria 3026 near the loading dock";

async function servePagedNotifications(
  page: Page,
  failSecondPage: boolean,
  list: Item[] = items,
): Promise<void> {
  await page.route("**/notifications**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("unread") === "true") {
      return route.fulfill(
        fulfillJson({ items: [], total: 1, page: 1, limit: 1, totalPages: 1 }),
      );
    }
    if (params.get("page") === "2" && failSecondPage) {
      return route.fulfill(fulfillJson({ message: "boom" }, 500));
    }
    return route.fulfill(
      fulfillJson({
        items: list.map(notification),
        total: 25,
        page: 1,
        limit: 20,
        totalPages: 2,
      }),
    );
  });
}

async function openNotifications(
  page: Page,
  fontScale?: number,
): Promise<void> {
  await signInAsDriver(page, { fontScale });
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await page.getByRole("heading", { name: "Notifications" }).waitFor();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`notifications @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the bell dot on Home", async ({ page }) => {
      await serveNotifications(page, items);
      await mockWorkingFatigue(page);
      await signInAsDriver(page);

      await expect(
        page.getByRole("button", { name: "Notifications, 2 unread" }),
      ).toBeVisible();
      await waitForHomeLoaded(page);
      await expectFullPageScreenshot(page, `home-bell-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("lists read and unread notifications", async ({ page }) => {
      await serveNotifications(page, items);
      await signInAsDriver(page);
      await page
        .getByRole("button", { name: "Notifications, 2 unread" })
        .click();

      const heading = page.getByRole("heading", { name: "Notifications" });
      await expect(heading).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Mark all read" }),
      ).toBeVisible();
      // El título entero, sin "Notificatio...", también a 360 px.
      const headingOverflow = await heading.evaluate(
        (node) => node.scrollWidth - node.clientWidth,
      );
      expect(headingOverflow).toBeLessThanOrEqual(0);
      await expect(page.getByText("Order TC-1042 assigned")).toBeVisible();
      await expect(page.getByText("9:41 AM")).toBeVisible();
      await expect(page.getByText("12 Nov")).toBeVisible();
      await expect(page.getByText("New", { exact: true })).toHaveCount(2);
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(vp.width);
      await expectFullPageScreenshot(page, `notifications-list-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("says You're all caught up when empty", async ({ page }) => {
      await serveNotifications(page, []);
      await signInAsDriver(page);
      await page.getByRole("button", { name: "Notifications" }).click();

      await expect(page.getByText("You're all caught up")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `notifications-empty-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("keeps the list and shows Try again at the end when page 2 fails", async ({
      page,
    }) => {
      await servePagedNotifications(page, true);
      await openNotifications(page);

      const retry = page.getByRole("button", { name: "Try again" });
      await expect(retry).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await retry.scrollIntoViewIfNeeded();
      await expect(page.getByText("Order TC-1042 assigned")).toBeAttached();
      await expectFullPageScreenshot(
        page,
        `notifications-page-error-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("shows the neutral label for a type the contract does not declare", async ({
      page,
    }) => {
      const unknown: Item = {
        id: "n-unknown",
        title: "Something happened",
        body: "A new kind of message.",
        read: false,
        sentAt: "2026-11-26T22:41:00.000Z",
      };
      await serveNotifications(page, [unknown]);
      await openNotifications(page);

      await expect(
        page.getByText("Notification", { exact: true }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `notifications-unknown-type-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("fits at 130% letter size", async ({ page }) => {
      await serveNotifications(page, items);
      await openNotifications(page, 1.3);

      await expect(page.getByText("Order TC-1042 assigned")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `notifications-list-130-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });
  });
}

test.describe("notifications with long texts @ 360x800", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("wraps titles and bodies three times longer than expected", async ({
    page,
  }) => {
    const long: Item[] = items.map((item) => ({
      ...item,
      title: `${item.title} ${LONG_TEXT}`,
      body: `${item.body} ${LONG_TEXT} ${LONG_TEXT}`,
    }));
    await serveNotifications(page, long);
    await openNotifications(page);

    await expect(page.getByText(/Order TC-1042 assigned Pickup/)).toBeVisible();
    await expectFullPageScreenshot(page, "notifications-long-text-360x800.png");
    await expectNoAxeViolations(page);
    await expectDriverErgonomics(page);
  });
});
