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
  mockWorkingFatigue,
  signInAsDriver,
  viewports,
  palletLines,
} from "./support/app";

const UPLOAD_HOST = "https://uploads.test";
const MIN_TARGET = 60;
const MIN_TEXT = 16;

type Backend = { registered: unknown[]; uploadUrlRequests: number };

function createdIncident(id: string) {
  return {
    id,
    reason: "SITE_ACCESS_DENIED",
    status: "OPEN",
    evidence: [],
    reasonOther: null,
    title: "Gate locked at Braeside",
    description: "Nobody answering at the gate after 20 minutes.",
    driver: { id: driverAccount.id, fullName: "Dana Driver", phone: null },
    orderId: null,
    orderNumber: null,
    reviewerId: null,
    reviewedAt: null,
    solvedAt: null,
    redactedAt: null,
    legalHold: false,
    createdAt: "2026-11-27T01:35:00.000Z",
    updatedAt: "2026-11-27T01:35:00.000Z",
  };
}

// El back y el almacenamiento simulados de los reportes (contracts/api-usage.md).
async function serveBackend(
  page: Page,
  options: { rejectWith?: string; failWith?: number } = {},
): Promise<Backend> {
  const backend: Backend = { registered: [], uploadUrlRequests: 0 };
  await page.route("**/incidents**", async (route) => {
    const request = route.request();
    // La navegación del navegador a /incidents/... no es del back.
    if (request.resourceType() === "document") return route.fallback();
    if (request.url().endsWith("/incidents/upload-url")) {
      backend.uploadUrlRequests += 1;
      return route.fulfill(
        fulfillJson(
          {
            uploadUrl: `${UPLOAD_HOST}/incidents/file-${backend.uploadUrlRequests}`,
            fileKey: `incidents/file-${backend.uploadUrlRequests}`,
            expiresInSeconds: 900,
          },
          201,
        ),
      );
    }
    if (request.method() === "POST" && options.failWith !== undefined) {
      return route.fulfill(fulfillJson({}, options.failWith));
    }
    if (request.method() === "POST" && options.rejectWith !== undefined) {
      return route.fulfill(
        fulfillJson(
          {
            statusCode: 400,
            message: options.rejectWith,
            error: "Bad Request",
          },
          400,
        ),
      );
    }
    if (request.method() === "POST") {
      backend.registered.push(request.postDataJSON());
      return route.fulfill(fulfillJson(createdIncident("inc-new"), 201));
    }
    return route.fulfill(fulfillJson(createdIncident("inc-new")));
  });
  await page.route(`${UPLOAD_HOST}/**`, (route) =>
    route.fulfill({
      status: 200,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "PUT",
      },
    }),
  );
  return backend;
}

// Hold the screen's own redirect timer (SENT_NOTICE_MS) so the capture of the
// notice never races the navigation that follows it.
async function holdRedirectTimer(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const held: (() => void)[] = [];
    const original = window.setTimeout.bind(window);
    const w = window as unknown as {
      __releaseSentRedirect: () => void;
    };
    w.__releaseSentRedirect = () => held.splice(0).forEach((fn) => fn());
    window.setTimeout = ((
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ) => {
      if (timeout === 1500 && typeof handler === "function") {
        held.push(() => handler(...args));
        return 0;
      }
      return original(handler, timeout, ...args);
    }) as typeof window.setTimeout;
  });
}

function homeOrder() {
  return {
    id: "o1",
    orderNumber: "TC-2026-00342",
    status: "EN_ROUTE_PICKUP",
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
    deliveryContactName: "Reception bay 4",
    deliveryContactPhone: "0390000002",
    deliveryInstructions: null,
    pickupWindowStart: "2026-11-26T22:00:00.000Z",
    pickupWindowEnd: "2026-11-26T23:00:00.000Z",
    deliveryWindowStart: "2026-11-27T00:30:00.000Z",
    deliveryWindowEnd: "2026-11-27T01:30:00.000Z",
    totalPallets: 6,
    cargoLines: palletLines(6),
    totalSpaces: 6,
    totalWeightKg: 2400,
    requiresTailLift: false,
    acceptedAt: "2026-11-26T21:42:00.000Z",
    cancellationReason: null,
    events: [],
  };
}

async function serveActiveOrder(page: Page): Promise<void> {
  const order = homeOrder();
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith(`/orders/${order.id}`)) {
      return route.fulfill(fulfillJson(order));
    }
    return route.fulfill(
      fulfillJson({
        items: [order],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    );
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
}

async function openForm(page: Page, fontScale?: number): Promise<void> {
  await signInAsDriver(page, { fontScale });
  await page.getByRole("button", { name: "Report incident" }).click();
  await expect(
    page.getByRole("heading", { name: "Report incident" }),
  ).toBeVisible();
}

async function chooseReason(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Reason", exact: true }).click();
  await page.getByRole("radio", { name }).click();
}

async function fillValidForm(page: Page): Promise<void> {
  await page
    .getByLabel("Title", { exact: true })
    .fill("Gate locked at Braeside");
  await chooseReason(page, "Site access denied");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Nobody answering at the gate after 20 minutes.");
}

// `count` es cuántos archivos debe haber después: la foto fija se baja antes
// de llegar al formulario y un envío temprano la dejaría fuera.
async function takePhoto(page: Page, count: number): Promise<void> {
  await page.getByRole("button", { name: "Take photo" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(`${count} of 5`)).toBeVisible();
}

async function choosePdf(page: Page): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "gate-notice.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await expect(page.getByText("gate-notice.pdf")).toBeVisible();
}

async function expectControlsLargeEnough(page: Page): Promise<void> {
  const controls = page.locator(
    'button, [role="button"], [role="radio"], input, textarea',
  );
  const count = await controls.count();
  for (let index = 0; index < count; index += 1) {
    const box = await controls.nth(index).boundingBox();
    if (box === null) continue;
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET);
  }
  const sizes = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => el.children.length === 0 && el.textContent?.trim())
      .map((el) => parseFloat(getComputedStyle(el).fontSize)),
  );
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(MIN_TEXT);
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`incident report @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("the Report incident button of Home", async ({ page }) => {
      await serveBackend(page);
      await signInAsDriver(page);

      await expect(
        page.getByRole("button", { name: "Report incident" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `incident-home-button-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("the Report incident button of the order in progress", async ({
      page,
    }) => {
      await serveBackend(page);
      await serveActiveOrder(page);
      await signInAsDriver(page);
      await page.getByTestId("order-card-o1").click();
      await expect(
        page.getByText("Active order", { exact: true }),
      ).toBeVisible();

      const reportButton = page.getByRole("button", {
        name: "Report incident",
      });
      await reportButton.scrollIntoViewIfNeeded();
      await expect(reportButton).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `incident-active-button-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);

      await reportButton.click();
      await expect(
        page.getByRole("heading", { name: "Report incident" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Order", exact: true }),
      ).toHaveCount(0);
      await expect(page.getByTestId("incident-order")).toContainText(
        "TC-2026-00342",
      );
      await expectFullPageScreenshot(
        page,
        `incident-order-locked-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
    });

    test("the empty form", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      await expect(
        page.getByPlaceholder("e.g. Gate locked at Braeside"),
      ).toBeVisible();
      await expect(page.getByText("0 of 5")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `incident-form-empty-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectControlsLargeEnough(page);
      await expectDriverErgonomics(page);
    });

    test("the errors beside each field, and nothing is sent", async ({
      page,
    }) => {
      const backend = await serveBackend(page);
      await openForm(page);

      await page.getByRole("button", { name: "Submit report" }).click();

      await expect(
        page.getByText("Title must be 3 to 120 characters."),
      ).toBeVisible();
      await expect(page.getByText("Choose a reason.")).toBeVisible();
      await expect(
        page.getByText("Description must be 10 to 2000 characters."),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `incident-form-errors-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
      expect(backend.registered).toEqual([]);
    });

    test("the empty form at 130% letter size", async ({ page }) => {
      await serveBackend(page);
      await openForm(page, 1.3);

      await expect(page.getByText("0 of 5")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `incident-form-empty-130-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("the reasons list", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      await page.getByRole("button", { name: "Reason", exact: true }).click();

      await expect(page.getByRole("radio")).toHaveCount(11);
      await expectFullPageScreenshot(page, `incident-reasons-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("Other asks for its own reason", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      await chooseReason(page, "Other");

      await expect(
        page.getByLabel("Other reason", { exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Submit report" }).click();
      await expect(
        page.getByText("Other reason must be 3 to 120 characters."),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Reason", exact: true })
        .scrollIntoViewIfNeeded();
      await expectFullPageScreenshot(
        page,
        `incident-form-other-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);

      await chooseReason(page, "Load damage");
      await expect(
        page.getByLabel("Other reason", { exact: true }),
      ).toHaveCount(0);
    });

    test("a photo and a PDF as evidence", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      await takePhoto(page, 1);
      await choosePdf(page);

      await expect(page.getByText("2 of 5")).toBeVisible();
      await expect(page.getByLabel("PDF file")).toBeVisible();
      await page
        .getByText("Evidence", { exact: true })
        .scrollIntoViewIfNeeded();
      await expectFullPageScreenshot(page, `incident-evidence-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("the camera explanation", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      await page.getByRole("button", { name: "Take photo" }).click();

      await expect(
        page.getByText(/TruckConnect needs the camera to photograph/),
      ).toBeVisible();
      // El último control del formulario: con él a la vista, la explicación
      // se ve entera, con "Not now", sobre la barra de envío.
      await page
        .getByRole("button", { name: "Choose file" })
        .scrollIntoViewIfNeeded();
      await expect(
        page.getByRole("button", { name: "Not now" }),
      ).toBeInViewport();
      await expectFullPageScreenshot(page, `incident-camera-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("the limit of 5 files", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);

      for (let shot = 1; shot <= 4; shot += 1) await takePhoto(page, shot);
      await choosePdf(page);

      await expect(page.getByText("5 of 5")).toBeVisible();
      await expect(page.getByText("Maximum 5 files")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Take photo" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Choose file" }),
      ).toBeDisabled();
      await page.getByText("Maximum 5 files").scrollIntoViewIfNeeded();
      await expectFullPageScreenshot(page, `incident-limit-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("the discard dialog", async ({ page }) => {
      await serveBackend(page);
      await openForm(page);
      await page.getByLabel("Title", { exact: true }).fill("Flat tyre");

      await page.getByRole("button", { name: "Close" }).click();

      await expect(page.getByText("Discard this report?")).toBeVisible();
      await expectFullPageScreenshot(page, `incident-discard-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);

      await page.getByRole("button", { name: "Keep editing" }).click();
      await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
        "Flat tyre",
      );
    });

    test("sends the report with its evidence and opens the new report", async ({
      page,
    }) => {
      const backend = await serveBackend(page);
      await holdRedirectTimer(page);
      await openForm(page);
      await fillValidForm(page);
      await takePhoto(page, 1);

      await page.getByRole("button", { name: "Submit report" }).click();

      await expect(
        page.getByText("Report sent. The office has been notified"),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-sent-${vp.name}.png`, {
        fullPage: false,
      });
      await page.evaluate(() =>
        (
          window as unknown as { __releaseSentRedirect: () => void }
        ).__releaseSentRedirect(),
      );
      await expect(page).toHaveURL(/\/incidents\/inc-new$/);
      expect(backend.uploadUrlRequests).toBe(1);
      expect(backend.registered).toEqual([
        {
          title: "Gate locked at Braeside",
          reason: "SITE_ACCESS_DENIED",
          description: "Nobody answering at the gate after 20 minutes.",
          evidence: [
            expect.objectContaining({
              fileKey: "incidents/file-1",
              fileMimeType: "image/jpeg",
            }),
          ],
        },
      ]);
    });

    test("saves the report in the queue when the server fails and says it will send later", async ({
      page,
    }) => {
      const backend = await serveBackend(page, { failWith: 503 });
      await holdRedirectTimer(page);
      await openForm(page);
      await fillValidForm(page);
      await takePhoto(page, 1);

      await page.getByRole("button", { name: "Submit report" }).click();

      await expect(
        page.getByText("Saved. It will send when you're back online"),
      ).toBeVisible();
      expect(backend.registered).toEqual([]);
      await expectFullPageScreenshot(page, `incident-queued-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("the back rejects the report and the form is kept", async ({
      page,
    }) => {
      const reason = "The title contains words the office cannot accept";
      const backend = await serveBackend(page, { rejectWith: reason });
      await openForm(page);
      await fillValidForm(page);
      await takePhoto(page, 1);

      await page.getByRole("button", { name: "Submit report" }).click();

      await expect(page.getByText(reason)).toBeVisible();
      await expect(page).toHaveURL(/\/incidents\/new/);
      await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
        "Gate locked at Braeside",
      );
      await expect(page.getByText("1 of 5")).toBeVisible();
      expect(backend.registered).toEqual([]);
      await expectFullPageScreenshot(page, `incident-rejected-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("opens a report the back rejected with its fields and the reason", async ({
      page,
    }) => {
      await serveBackend(page);
      // My incidents lists an empty page: the form is what this test is about.
      await page.route("**/incidents?**", (route) =>
        route.request().resourceType() === "document"
          ? route.fallback()
          : route.fulfill(
              fulfillJson({
                items: [],
                total: 0,
                page: 1,
                limit: 20,
                totalPages: 1,
              }),
            ),
      );
      await page.addInitScript(
        ({ key, value }) => localStorage.setItem(key, value),
        {
          key: "incident-drafts.json",
          value: JSON.stringify({
            state: {
              drafts: {
                "rejected-1": {
                  id: "rejected-1",
                  driverId: driverAccount.id,
                  form: {
                    title: "Gate locked at Braeside",
                    reason: "SITE_ACCESS_DENIED",
                    reasonOther: "",
                    description:
                      "Nobody answering at the gate after 20 minutes.",
                    orderId: null,
                  },
                  evidence: [],
                  rejectedAt: "2026-11-26T01:35:00.000Z",
                  expiresAt: "2026-12-11T01:35:00.000Z",
                  message: "The order is no longer yours.",
                },
              },
            },
            version: 0,
          }),
        },
      );
      await signInAsDriver(page);
      await page.getByRole("tab", { name: /Profile/ }).click();
      const row = page.getByRole("button", { name: "My incidents" });
      await row.scrollIntoViewIfNeeded();
      await row.click();
      await page
        .getByRole("button", { name: /Gate locked at Braeside/ })
        .click();

      await expect(
        page.getByRole("heading", { name: "Report incident" }),
      ).toBeVisible();
      await expect(
        page.getByText(/The order is no longer yours/),
      ).toBeVisible();
      await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
        "Gate locked at Braeside",
      );
      await expectFullPageScreenshot(
        page,
        `incident-from-rejected-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
    });
  });
}

test.describe("incident report with long texts @ 360x800", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("keeps a long title and description readable", async ({ page }) => {
    await serveBackend(page);
    await openForm(page);
    const title = "Gate locked at the Braeside depot on Governor Road";
    await page.getByLabel("Title", { exact: true }).fill(title.slice(0, 120));
    await page
      .getByLabel("Description", { exact: true })
      .fill(
        "Nobody answered the intercom at Unit 14B, 1280 Princes Highway, Laverton North. ".repeat(
          3,
        ),
      );

    await expectFullPageScreenshot(page, "incident-form-long-text-360x800.png");
    await expectNoAxeViolations(page);
    await expectDriverErgonomics(page);
  });
});
