/**
 * Fatigue screen: visual regression + accessibility. Moved out of
 * tests/ui.spec.ts so each story owns its own spec file. The rules about
 * baselines are in the header of tests/ui.spec.ts.
 */
import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import {
  DRIVER_EMAIL,
  FIXED_NOW,
  driverAccount,
  expectElementScreenshot,
  expectFullPageScreenshot,
  mockDriverLogin,
  mockEmptyLists,
  signInAsDriver,
  expectNoAxeViolations,
  viewports,
  waitForAnimationsToFinish,
} from "./support/app";
import { expectDriverErgonomics, openAt } from "./support/ergonomics";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await page.route("**/auth/**", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ message: "Unauthorized" }),
    }),
  );
});

// Las formas de contracts/api-usage.md; 5h 30m trabajadas, break en 2h 12m.
async function mockFatigue(
  page: Page,
  status: Record<string, unknown> = {},
  events: unknown[] | "error" = [],
  week: Record<string, unknown> | "error" = {},
): Promise<void> {
  const now = FIXED_NOW.getTime();
  const fulfill = (body: unknown, code = 200) => ({
    status: code,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
  await page.route("**/fatigue/**", (route) => {
    const url = route.request().url();
    if (url.includes("/fatigue/status")) {
      return route.fulfill(
        fulfill({
          state: "working",
          driverId: driverAccount.id,
          hoursWorked: 5.5,
          breakMinutes: 45,
          dayStartedAt: new Date(now - 5.5 * 3_600_000).toISOString(),
          lastBreakEndAt: null,
          nextBreakDueAt: new Date(now + 132 * 60_000).toISOString(),
          hoursRemaining: 6.5,
          ...status,
        }),
      );
    }
    if (url.includes("/fatigue/week-summary")) {
      return week === "error"
        ? route.fulfill(fulfill({ message: "boom" }, 500))
        : route.fulfill(
            fulfill({
              totalHoursWorked: 38.1667,
              remainingHours: 33.8333,
              byDay: weekByDay,
              ...week,
            }),
          );
    }
    if (url.includes("/fatigue/end-day")) {
      return route.fulfill(fulfill({ ...endedDay }));
    }
    if (url.includes("/fatigue/events")) {
      return events === "error"
        ? route.fulfill(fulfill({ message: "boom" }, 500))
        : route.fulfill(fulfill(events));
    }
    return route.fulfill(fulfill([]));
  });
}

// La semana del mockup 12, de lunes a viernes.
const weekByDay = [
  { date: "2026-11-23", hours: 7.8 },
  { date: "2026-11-24", hours: 9 },
  { date: "2026-11-25", hours: 6.0333 },
  { date: "2026-11-26", hours: 9.8333 },
  { date: "2026-11-27", hours: 5.5 },
];

// Cinco eventos de hoy, a hora fija de Melbourne para que la captura no varíe.
const todayEvents = [
  ["DAY_START", "2026-11-26T19:35:00.000Z"],
  ["BREAK_START", "2026-11-26T22:48:00.000Z"],
  ["BREAK_END", "2026-11-26T23:03:00.000Z"],
  ["BREAK_START", "2026-11-27T01:00:00.000Z"],
  ["BREAK_END", "2026-11-27T01:30:00.000Z"],
].map(([eventType, timestamp], index) => ({
  id: `e${index + 1}`,
  eventType,
  driverId: driverAccount.id,
  timestamp,
}));

const endedDay = { state: "off_duty", hoursWorked: 5.5, hoursRemaining: 6.5 };

// La app reintenta una lectura fallida 3 veces (1 s, 2 s, 4 s) antes del error.
const QUERY_RETRY_TIMEOUT_MS = 15_000;

async function openFatigue(
  page: Page,
  { fontScale }: { fontScale?: number } = {},
): Promise<void> {
  await mockDriverLogin(page);
  if (fontScale === undefined) {
    await signInAsDriver(page);
  } else {
    // signInAsDriver navega a la raíz sin escala: aquí se abre con `?fontScale=`.
    await openAt(page, "/", { fontScale });
    await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill("secret");
    await page.getByRole("button", { name: "Sign in" }).click();
  }
  await page.getByRole("tab", { name: /Fatigue/ }).click();
  await page.getByRole("heading", { name: "Fatigue" }).waitFor();
}

for (const vp of viewports) {
  test.describe(`fatigue @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the hours ring and the three stats", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      await expect(
        page.getByText("5h 30m", { exact: true }).first(),
      ).toBeVisible();
      await expect(page.getByText("2h 12m")).toBeVisible();
      await expect(page.getByText("38h / 72h")).toBeVisible();
      await expectFullPageScreenshot(page, `fatigue-${vp.name}.png`);
    });

    test("lists today's events", async ({ page }) => {
      await mockFatigue(page, {}, todayEvents);
      await openFatigue(page);

      await expect(page.getByText("5 events")).toBeVisible();
      await expect(page.getByText("15 min", { exact: true })).toBeVisible();
      await expect(page.getByText("12:30 PM", { exact: true })).toBeVisible();
      const events = page.getByTestId("today-events");
      await events.scrollIntoViewIfNeeded();
      await expectElementScreenshot(events, `fatigue-events-${vp.name}.png`);
    });

    test("says there are no events yet", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      await expect(page.getByText("No events yet today.")).toBeVisible();
      await expectFullPageScreenshot(page, `fatigue-no-events-${vp.name}.png`);
    });

    test("shows the events error and keeps the ring", async ({ page }) => {
      await mockFatigue(page, {}, "error");
      await openFatigue(page);

      await expect(
        page.getByText(/^Could not load today's events\./),
      ).toBeVisible({ timeout: QUERY_RETRY_TIMEOUT_MS });
      await expect(
        page.getByText("5h 30m", { exact: true }).first(),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `fatigue-events-error-${vp.name}.png`,
      );
    });

    test("shows the amber and red tones", async ({ page }) => {
      await mockFatigue(page, { hoursWorked: 10, hoursRemaining: 2 });
      await openFatigue(page);
      await expect(page.getByText("10h 00m")).toBeVisible();
      await expectFullPageScreenshot(page, `fatigue-amber-${vp.name}.png`);

      await page.unrouteAll({ behavior: "ignoreErrors" });
      await mockDriverLogin(page);
      await mockFatigue(page, { hoursWorked: 11.5, hoursRemaining: 0.5 });
      await page.reload();
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Fatigue/ }).click();
      await expect(page.getByText("11h 30m")).toBeVisible();
      await expectFullPageScreenshot(page, `fatigue-red-${vp.name}.png`);
    });

    test("asks to end a day that was never closed", async ({ page }) => {
      await mockFatigue(page, {
        hoursWorked: 59.35,
        hoursRemaining: 0,
        dayStartedAt: new Date(
          FIXED_NOW.getTime() - 59.35 * 3_600_000,
        ).toISOString(),
      });
      await openFatigue(page);

      await expect(page.getByText("Day not closed")).toBeVisible();
      await expect(page.getByText("59h 21m")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "End Day" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Take Break" }),
      ).toHaveCount(0);
      await expect(page.getByText("No events yet today.")).toBeVisible();
      await expect(page.getByText("Total worked")).toBeAttached();
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(
        page,
        `fatigue-day-not-closed-${vp.name}.png`,
      );
    });

    test("fits a day that was never closed at 130%", async ({ page }) => {
      await mockFatigue(page, {
        hoursWorked: 25,
        hoursRemaining: 0,
        dayStartedAt: new Date(
          FIXED_NOW.getTime() - 25 * 3_600_000,
        ).toISOString(),
      });
      await openFatigue(page, { fontScale: 1.3 });

      await expect(page.getByText("Day not closed")).toBeVisible();
      await expect(page.getByText("No events yet today.")).toBeVisible();
      await expect(page.getByText("Total worked")).toBeAttached();
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(
        page,
        `fatigue-day-not-closed-130-${vp.name}.png`,
      );
    });

    test("warns that new orders cannot be accepted", async ({ page }) => {
      await mockFatigue(page, {
        hoursWorked: 12,
        hoursRemaining: 0,
        nextBreakDueAt: new Date(
          FIXED_NOW.getTime() - 30 * 60_000,
        ).toISOString(),
      });
      await openFatigue(page);

      await expect(page.getByText("You can't accept new orders")).toBeVisible();
      await expect(page.getByText("Daily limit reached")).toBeVisible();
      await expect(page.getByText("Break overdue")).toBeVisible();
      await expectFullPageScreenshot(page, `fatigue-blocked-${vp.name}.png`);
    });

    test("shows no warning inside the hours", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      await expect(page.getByText("5h 30m").first()).toBeVisible();
      await expect(page.getByText("You can't accept new orders")).toHaveCount(
        0,
      );
      await expectDriverErgonomics(page);
    });

    test("shows the error with Try again when the server fails", async ({
      page,
    }) => {
      await page.route("**/fatigue/**", (route) =>
        route.fulfill({ status: 500 }),
      );
      await openFatigue(page);

      await expect(
        page.getByRole("button", { name: "Try again" }).first(),
      ).toBeVisible({ timeout: QUERY_RETRY_TIMEOUT_MS });
      await expectFullPageScreenshot(page, `fatigue-error-${vp.name}.png`);
    });

    test("shows the week section error with Try again", async ({ page }) => {
      await mockFatigue(page);
      await page.route("**/fatigue/week-summary", (route) =>
        route.fulfill({ status: 500 }),
      );
      await openFatigue(page);

      await expect(page.getByText(/^Could not load this week\./)).toBeVisible({
        timeout: QUERY_RETRY_TIMEOUT_MS,
      });
      await expectFullPageScreenshot(page, `fatigue-week-error-${vp.name}.png`);
    });

    test("shows the week error below the fold", async ({ page }) => {
      await mockFatigue(page, {}, todayEvents, "error");
      await openFatigue(page);

      const week = page.getByTestId("week-summary");
      await expect(week.getByText(/^Could not load this week\./)).toBeVisible({
        timeout: QUERY_RETRY_TIMEOUT_MS,
      });
      await week.scrollIntoViewIfNeeded();
      await expectElementScreenshot(
        week,
        `fatigue-week-error-section-${vp.name}.png`,
      );
    });

    test("shows the week with a row per day", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      const week = page.getByTestId("week-summary");
      await week.scrollIntoViewIfNeeded();
      await expect(page.getByText("Total worked")).toBeVisible();
      // La página completa no muestra la sección (la pantalla hace scroll
      // por dentro): se captura el bloque con sus cinco días.
      await expectElementScreenshot(week, `fatigue-week-${vp.name}.png`);
    });

    test("asks End your day? and has no accessibility violations", async ({
      page,
    }) => {
      await mockFatigue(page);
      await openFatigue(page);
      await page.getByRole("button", { name: "End Day" }).click();

      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByText("End your day?")).toBeVisible();
      await waitForAnimationsToFinish(page);
      await expectFullPageScreenshot(page, `fatigue-end-day-${vp.name}.png`);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(
        results.violations,
        JSON.stringify(results.violations, null, 2),
      ).toEqual([]);
    });

    test("shows the action buttons while working", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      await expect(
        page.getByRole("button", { name: "Take Break" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "End Day" })).toBeVisible();
    });

    test("shows the loading skeleton before the data arrives", async ({
      page,
    }) => {
      await page.route("**/fatigue/**", () => new Promise(() => undefined));
      await openFatigue(page);

      await expect(page.getByLabel("Loading your hours")).toBeVisible();
      await expectDriverErgonomics(page);
      await expectFullPageScreenshot(page, `fatigue-loading-${vp.name}.png`);
    });

    test("shows only the week failing and keeps the ring and the events", async ({
      page,
    }) => {
      await mockFatigue(page, {}, todayEvents, "error");
      await openFatigue(page);

      await expect(page.getByText(/^Could not load this week\./)).toBeVisible({
        timeout: QUERY_RETRY_TIMEOUT_MS,
      });
      await expect(page.getByText("5 events")).toBeVisible();
      await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(
        1,
      );
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(
        page,
        `fatigue-week-only-error-${vp.name}.png`,
      );
    });

    test("shows one error with one Try again when all three fail", async ({
      page,
    }) => {
      await mockFatigue(page, {}, "error", "error");
      await page.route("**/fatigue/status", (route) =>
        route.fulfill({ status: 500 }),
      );
      await openFatigue(page);

      await expect(page.getByText(/^Could not load your hours\./)).toBeVisible({
        timeout: QUERY_RETRY_TIMEOUT_MS,
      });
      await expect(
        page
          .getByTestId("load-error")
          .filter({ hasText: "your hours" })
          .getByRole("button", { name: "Try again" }),
      ).toHaveCount(1);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(page, `fatigue-all-error-${vp.name}.png`);
    });

    test("says each section is empty", async ({ page }) => {
      await mockFatigue(page, {}, [], {
        totalHoursWorked: 0,
        remainingHours: 72,
        byDay: [],
      });
      await openFatigue(page);

      await expect(page.getByText("No events yet today.")).toBeVisible();
      await expect(
        page.getByText("No hours worked yet this week."),
      ).toBeVisible();
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(page, `fatigue-empty-${vp.name}.png`);
    });

    test("keeps Next break in within two lines at 12 px", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);

      const next = page.getByText("Next break in", { exact: true });
      const remaining = page.getByText("Remaining", { exact: true });
      await expect(next).toBeVisible();
      const nextBox = await next.boundingBox();
      const remainingBox = await remaining.boundingBox();
      // At 12 px (the design-system floor, as the PR review asked) it may wrap to two lines on a
      // 360 px screen; it must never shrink or run past that.
      expect(nextBox?.height).toBeLessThanOrEqual(
        (remainingBox?.height ?? 0) * 2 + 1,
      );
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("holds at 130% of font size with data", async ({ page }) => {
      await mockFatigue(page, {}, todayEvents);
      await openFatigue(page, { fontScale: 1.3 });

      await expect(page.getByText("5 events")).toBeVisible();
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
      await expectFullPageScreenshot(page, `fatigue-130-${vp.name}.png`);
    });

    test("holds at 130% when the week fails", async ({ page }) => {
      await mockFatigue(page, {}, todayEvents, "error");
      await openFatigue(page, { fontScale: 1.3 });

      await expect(page.getByText(/^Could not load this week\./)).toBeVisible({
        timeout: QUERY_RETRY_TIMEOUT_MS,
      });
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("holds with values three times longer than expected", async ({
      page,
    }) => {
      await mockFatigue(
        page,
        { hoursWorked: 111.5, hoursRemaining: 0 },
        todayEvents,
        { totalHoursWorked: 999.5 },
      );
      await openFatigue(page, { fontScale: 1.3 });

      await expect(page.getByText("111h 30m").first()).toBeVisible();
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow at ${vp.width}px`).toBe(false);
      await expectDriverErgonomics(page);
      await expectFullPageScreenshot(page, `fatigue-long-${vp.name}.png`);
    });

    test("has no horizontal scroll", async ({ page }) => {
      await mockFatigue(page);
      await openFatigue(page);
      await page.getByText("5h 30m", { exact: true }).first().waitFor();

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow at ${vp.width}px`).toBe(false);
    });

    test("has no accessibility violations (axe-core)", async ({ page }) => {
      await mockFatigue(page, {}, todayEvents);
      await openFatigue(page);
      await page.getByText("5h 30m", { exact: true }).first().waitFor();
      await page.getByText("5 events").waitFor();
      await expectDriverErgonomics(page);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(
        results.violations,
        JSON.stringify(results.violations, null, 2),
      ).toEqual([]);
    });
  });
}
