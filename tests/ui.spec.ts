/**
 * Visual regression + accessibility gate.
 *
 * - toHaveScreenshot() compares pixel-by-pixel against an approved baseline.
 *   Only the Linux baseline (tests/ui.spec.ts-snapshots/*-linux.png) is
 *   versioned and binding. On Linux (e.g. the factory worker), generate or
 *   update it the usual way: npx playwright test --update-snapshots, then
 *   commit the PNG like any other file. On every PR,
 *   .github/workflows/visual-baselines.yml only COMPARES: it never
 *   regenerates, commits or pushes, so a red check always lands on the PR's
 *   real HEAD and the diff is left as the visual-diff artifact for a person
 *   to look at. Accepting a new baseline is a separate, deliberate act: a
 *   human runs that workflow by hand against the PR's branch. The baseline
 *   still only ever comes from one place, which is what stops two UI PRs in
 *   parallel from fighting over the same binary file.
 *
 * - On any other platform (Windows, macOS) there is no versioned baseline:
 *   *-win32.png is gitignored. The first local run creates one and every run
 *   after that compares against it, but it's local and nobody reviewed it,
 *   so it's informative only, not what decides whether a PR passes. The
 *   command says so itself (see tests/support/visual-baseline-notice.ts,
 *   wired as globalSetup in playwright.config.ts). That first run does NOT
 *   fail for the snapshots it had to create: it names each one and carries
 *   on. A snapshot that already exists and differs still fails.
 *
 * - AxeBuilder runs automated accessibility checks (contrast, labels, etc.).
 *   Requires: npm i -D @axe-core/playwright
 *
 * - REQUIRED in playwright.config.ts: a `webServer` block with
 *   `reuseExistingServer` off by default, so the suite boots its own dev
 *   server and never adopts one that belongs to another project answering on
 *   the same port. The Stop hook runs `npx playwright test` standalone;
 *   without webServer every test dies with ERR_CONNECTION_REFUSED and blocks
 *   the session for a reason unrelated to the code.
 */
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import {
  APP_URL,
  DRIVER_EMAIL,
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  signInAsDriver,
  waitForHomeLoaded,
  viewports,
} from "./support/app";
import { expectScreenChecks, noSignal, triple } from "./support/screen-states";

// La captura no puede depender de que haya un backend arriba: toda llamada a
// la API se responde aquí, con la forma de docs/openapi.json. El patrón cubre
// cualquier host, así que nunca toca un API real (ni el de otro proyecto en
// localhost:3000).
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

for (const vp of viewports) {
  test.describe(`sign-in @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("matches approved baseline", async ({ page }) => {
      await page.goto(APP_URL);
      // Sin sesión, "/" cae en el login: se captura con su encabezado ya visible.
      await page.getByText("Welcome back").waitFor();
      await expectFullPageScreenshot(page, `sign-in-${vp.name}.png`);
    });

    test("no signal while signing in", async ({ page }) => {
      await page.route("**/auth/login", noSignal);
      await page.goto(APP_URL);
      await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
      await page.getByLabel("Password", { exact: true }).fill("secret");
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(
        page.getByText("Could not sign in. No signal. Check your connection."),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `sign-in-offline-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("the server is down while signing in", async ({ page }) => {
      await page.route("**/auth/login", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "down" }),
        }),
      );
      await page.goto(APP_URL);
      await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
      await page.getByLabel("Password", { exact: true }).fill("secret");
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(
        page.getByText(/Could not sign in. TruckConnect did not respond/),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `sign-in-server-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("at 130% font size", async ({ page }) => {
      await page.goto(`${APP_URL}?fontScale=1.3`);
      await page.getByText("Welcome back").waitFor();

      await expectFullPageScreenshot(page, `sign-in-130-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("with a long email in the field", async ({ page }) => {
      await page.goto(APP_URL);
      await page
        .getByLabel("Email", { exact: true })
        .fill(triple("driver@truckconnect.test"));

      await expectFullPageScreenshot(page, `sign-in-long-text-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("has no horizontal scroll", async ({ page }) => {
      await page.goto(APP_URL);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow at ${vp.width}px`).toBe(false);
    });
  });
}

test("has no accessibility violations (axe-core)", async ({ page }) => {
  await page.goto(APP_URL);
  await page.getByText("Welcome back").waitFor();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});

for (const vp of viewports) {
  test.describe(`sign-in flow @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("signs in and lands on Home with the tab bar", async ({ page }) => {
      await mockDriverLogin(page);
      await mockWorkingFatigue(page);

      await signInAsDriver(page);

      await expect(page.getByText("Welcome back")).toHaveCount(0);
      await page.getByRole("heading", { name: "Home" }).waitFor();
      await waitForHomeLoaded(page);
      await expectFullPageScreenshot(page, `home-${vp.name}.png`);
    });

    test("home has no accessibility violations (axe-core)", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();

      expect(
        results.violations,
        JSON.stringify(results.violations, null, 2),
      ).toEqual([]);
    });

    test("profile shows Log out and the confirmation dialog", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      await page.getByRole("heading", { name: "Profile" }).waitFor();
      await expectFullPageScreenshot(page, `profile-${vp.name}.png`);

      await page.getByRole("button", { name: "Log out" }).click();

      await expect(page.getByText("Log out?")).toBeVisible();
      await expectFullPageScreenshot(page, `log-out-dialog-${vp.name}.png`);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(
        results.violations,
        JSON.stringify(results.violations, null, 2),
      ).toEqual([]);
    });

    test("log out dialog never renders aria-modal without a role", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      await page.getByRole("heading", { name: "Profile" }).waitFor();

      // react-native-web's Modal paints its container with aria-modal one
      // render before it gets role="dialog", and again while it fades out.
      // Axe can land on either frame, so watch every mutation instead of
      // sampling once.
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { __orphanModals: string[] }).__orphanModals =
          seen;
        const check = () => {
          document
            .querySelectorAll('[aria-modal="true"]:not([role])')
            .forEach((node) => seen.push(node.outerHTML.slice(0, 120)));
        };
        new MutationObserver(check).observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
        });
      });

      for (let round = 0; round < 2; round += 1) {
        await page.getByRole("button", { name: "Log out" }).click();
        await expect(page.getByText("Log out?")).toBeVisible();
        await page.getByRole("button", { name: "Cancel" }).click();
        await expect(page.getByText("Log out?")).toHaveCount(0);
      }

      const orphans = await page.evaluate(
        () =>
          (window as unknown as { __orphanModals: string[] }).__orphanModals,
      );
      expect(orphans).toEqual([]);
    });

    test("log out dialog keeps focus inside, closes on Escape and returns focus", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      const opener = page.getByRole("button", { name: "Log out" });
      await opener.click();
      await expect(page.getByText("Log out?")).toBeVisible();

      const dialog = page.getByTestId("confirm-dialog");
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(dialog).toHaveAttribute("role", "dialog");
      for (let press = 0; press < 5; press += 1) {
        await page.keyboard.press("Tab");
        const inside = await dialog.evaluate((node) =>
          node.contains(document.activeElement),
        );
        expect(inside, `focus left the dialog after Tab #${press + 1}`).toBe(
          true,
        );
      }
      await page.keyboard.press("Shift+Tab");
      expect(
        await dialog.evaluate((n) => n.contains(document.activeElement)),
      ).toBe(true);

      await page.keyboard.press("Escape");
      await expect(page.getByText("Log out?")).toHaveCount(0);
      await expect(opener).toBeFocused();
    });

    test("log out dialog has no horizontal scroll", async ({ page }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      await page.getByRole("button", { name: "Log out" }).click();
      await expect(page.getByText("Log out?")).toBeVisible();

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow at ${vp.width}px`).toBe(false);
    });

    test("Cancel keeps the session and Log out returns to the sign-in", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      let logoutCalls = 0;
      await page.route("**/auth/logout", (route) => {
        logoutCalls += 1;
        return route.fulfill({ status: 204 });
      });
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();

      await page.getByRole("button", { name: "Log out" }).click();
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByText("Log out?")).toHaveCount(0);
      expect(logoutCalls).toBe(0);

      await page.getByRole("button", { name: "Log out" }).click();
      await page
        .getByTestId("confirm-dialog")
        .getByRole("button", { name: "Log out" })
        .click();

      await expect(page.getByText("Welcome back")).toBeVisible();
      expect(logoutCalls).toBe(1);
    });

    test("signs out with a notice when the driver signed in on another phone", async ({
      page,
    }) => {
      await mockDriverLogin(page);
      await signInAsDriver(page);
      // Desde aquí el back ya no reconoce esta sesión.
      await page.route("**/auth/me", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 401,
            message: "Signed in on another device",
            error: "SESSION_REPLACED",
          }),
        }),
      );
      await page.getByRole("tab", { name: /Profile/ }).click();

      await expect(page.getByText("Signed in on another device")).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
      await expectFullPageScreenshot(page, `sign-in-replaced-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("tells how many changes were lost when another phone took over", async ({
      page,
    }) => {
      // Tres pasos esperando red: el envío falla sin señal y se quedan en cola.
      await page.addInitScript(
        ({ key, value }) => localStorage.setItem(key, value),
        {
          key: "offline-queue.json",
          value: JSON.stringify({
            state: {
              actions: ["AT_PICKUP", "LOADED", "IN_TRANSIT"].map(
                (status, index) => ({
                  id: `queued-${index}`,
                  kind: "order-status",
                  driverId: driverAccount.id,
                  createdAt: `2026-11-27T01:2${index}:00.000Z`,
                  attempts: 0,
                  orderId: "order-1",
                  status,
                }),
              ),
            },
            version: 0,
          }),
        },
      );
      await page.route(
        (url) => url.pathname.startsWith("/orders/"),
        (route) =>
          route.request().method() === "GET"
            ? route.fallback()
            : noSignal(route),
      );
      await mockDriverLogin(page);
      await signInAsDriver(page);
      await page.route("**/auth/me", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 401,
            message: "Signed in on another device",
            error: "SESSION_REPLACED",
          }),
        }),
      );
      await page.getByRole("tab", { name: /Profile/ }).click();

      await expect(
        page.getByText(
          "3 changes weren't synced and won't be sent from this phone.",
        ),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `sign-in-replaced-unsynced-${vp.name}.png`,
      );
      await expectScreenChecks(page);
    });

    test("shows the error and keeps the email on bad credentials", async ({
      page,
    }) => {
      await page.goto(APP_URL);
      await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
      await page.getByLabel("Password", { exact: true }).fill("wrong");
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(
        page.getByText(
          "Incorrect email or password, or the account is not active",
        ),
      ).toBeVisible();
      await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
        DRIVER_EMAIL,
      );
      await expectFullPageScreenshot(page, `sign-in-error-${vp.name}.png`);
    });
  });
}

test("keeps Sign in visible at 360x800 with the password field focused", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(APP_URL);

  await page.getByLabel("Password", { exact: true }).focus();

  await expect(page.getByRole("button", { name: "Sign in" })).toBeInViewport();
});

test("login screen has no accessibility violations with an error shown", async ({
  page,
}) => {
  await page.goto(APP_URL);
  await page.getByLabel("Email", { exact: true }).fill(DRIVER_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Incorrect email or password").waitFor();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();

  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});
