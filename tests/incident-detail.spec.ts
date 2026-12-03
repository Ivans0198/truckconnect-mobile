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
  waitForAnimationsToFinish,
} from "./support/app";

const CREATED_AT = "2026-11-26T22:10:00.000Z";
const MIN_TARGET = 60;
const PHOTO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#94A3B8"/><circle cx="160" cy="120" r="60" fill="#E2E8F0"/></svg>';

function evidence(id: string, kind: "photo" | "pdf") {
  const isPdf = kind === "pdf";
  return {
    id,
    fileKey: `incidents/${id}.${isPdf ? "pdf" : "jpg"}`,
    fileMimeType: isPdf ? "application/pdf" : "image/jpeg",
    fileSizeBytes: 250_000,
    downloadUrl: `https://files.test/incidents/${id}.${isPdf ? "pdf" : "svg"}`,
    createdAt: CREATED_AT,
  };
}

const base = {
  id: "inc-1",
  reason: "VEHICLE_BREAKDOWN",
  status: "IN_REVIEW",
  evidence: [] as unknown[],
  reasonOther: null,
  title: "Flat tyre on the Monash",
  description: "Rear left tyre blew out near the Clyde Road exit.",
  driver: { id: driverAccount.id, fullName: "Dana Driver", phone: null },
  orderId: "order-1",
  orderNumber: "TC-1001",
  reviewerId: "reviewer-1",
  reviewedAt: "2026-11-27T00:00:00.000Z",
  solvedAt: null,
  redactedAt: null,
  legalHold: false,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

const withPhotos = {
  ...base,
  evidence: [evidence("ev-1", "photo"), evidence("ev-2", "photo")],
};
const withPdf = { ...base, evidence: [evidence("ev-3", "pdf")] };
const redacted = {
  ...base,
  status: "SOLVED",
  title: null,
  description: null,
  driver: null,
  orderId: null,
  orderNumber: null,
  solvedAt: "2026-11-27T01:00:00.000Z",
  redactedAt: "2026-11-28T00:00:00.000Z",
};

async function serveIncident(
  page: Page,
  respond: { status: number; body: unknown },
): Promise<void> {
  await page.route("**/incidents/inc-1", (route) =>
    route.fulfill(fulfillJson(respond.body, respond.status)),
  );
  await page.route("https://files.test/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: PHOTO_SVG,
    }),
  );
}

// La web no tiene aún un acceso al detalle: se navega por dentro de la app,
// con la sesión ya abierta.
async function openDetail(page: Page, fontScale?: number): Promise<void> {
  await signInAsDriver(page, { fontScale });
  await page.evaluate(() => {
    window.history.pushState({}, "", "/incidents/inc-1");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByRole("heading", { name: "Incident" })).toBeVisible();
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
  test.describe(`incident detail @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("with photos", async ({ page }) => {
      await serveIncident(page, { status: 200, body: withPhotos });
      await openDetail(page);

      await expect(page.getByText("TC-1001")).toBeVisible();
      await expect(page.getByText("27 Nov 2026, 9:10 AM")).toBeVisible();
      await expect(page.getByText("27 Nov 2026, 11:00 AM")).toBeVisible();
      await expect(
        page.getByLabel("Photo 2 of 2", { exact: true }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-photos-${vp.name}.png`);
      await expectTargetsAtLeast60(page);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("loading", async ({ page }) => {
      // La ruta nunca responde: el esqueleto se queda a la vista.
      await page.route("**/incidents/inc-1", () => undefined);
      await openDetail(page);

      await expect(
        page.getByRole("progressbar", { name: "Loading this report" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-loading-${vp.name}.png`);
    });

    test("with a PDF", async ({ page }) => {
      await serveIncident(page, { status: 200, body: withPdf });
      await openDetail(page);

      await expect(page.getByLabel("Open PDF 1")).toBeVisible();
      await expectFullPageScreenshot(page, `incident-pdf-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("redacted", async ({ page }) => {
      await serveIncident(page, { status: 200, body: redacted });
      await openDetail(page);

      await expect(
        page.getByText(
          "This report's details were cleared under the retention policy",
        ),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-redacted-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("not available", async ({ page }) => {
      await serveIncident(page, { status: 404, body: { message: "nope" } });
      await openDetail(page);

      await expect(page.getByText("This report isn't available")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back to my incidents" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-missing-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("with an error", async ({ page }) => {
      await serveIncident(page, { status: 500, body: { message: "boom" } });
      await openDetail(page);

      await expect(page.getByText(/Could not load this report/)).toBeVisible({
        timeout: 20_000,
      });
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `incident-error-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("an unknown status and reason show the neutral label", async ({
      page,
    }) => {
      await serveIncident(page, {
        status: 200,
        body: { ...base, status: "ESCALATED", reason: "SOMETHING_NEW" },
      });
      await openDetail(page);

      await expect(page.getByText("Flat tyre on the Monash")).toBeVisible();
      await expectFullPageScreenshot(page, `incident-unknown-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("with photos at 130% letter size", async ({ page }) => {
      await serveIncident(page, { status: 200, body: withPhotos });
      await openDetail(page, 1.3);

      await expect(page.getByText("TC-1001")).toBeVisible();
      await expectFullPageScreenshot(page, `incident-130-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });

    test("a photo full size", async ({ page }) => {
      await serveIncident(page, { status: 200, body: withPhotos });
      await openDetail(page);

      await page.getByLabel("Open photo 1 of 2").click();
      await expect(page.getByLabel("Close photo")).toBeVisible();
      await waitForAnimationsToFinish(page);
      await expectFullPageScreenshot(
        page,
        `incident-photo-large-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectDriverErgonomics(page);
    });
  });
}

test.describe("incident detail with long texts @ 360x800", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("wraps a title and a description three times longer", async ({
    page,
  }) => {
    const title = "Gate locked at the Braeside depot on Governor Road";
    const description =
      "Nobody answered the intercom at Unit 14B, 1280 Princes Highway, Laverton North.";
    await serveIncident(page, {
      status: 200,
      body: {
        ...base,
        title: `${title} ${title} ${title}`,
        description: `${description} ${description} ${description}`,
      },
    });
    await openDetail(page);

    await expect(page.getByText(/Gate locked at the Braeside/)).toBeVisible();
    await expectFullPageScreenshot(page, "incident-long-text-360x800.png");
    await expectNoAxeViolations(page);
    await expectDriverErgonomics(page);
  });
});
