import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  signInAsDriver,
  viewports,
} from "./support/app";
import { expectDriverErgonomics } from "./support/ergonomics";

const MS_PER_DAY = 86_400_000;
// La query reintenta antes de rendirse: el error tarda en aparecer.
const QUERY_RETRIES_MS = 30_000;

// Las formas de contracts/api-usage.md. Las fechas cuentan desde el reloj fijo.
function documentIn(
  id: string,
  docType: string,
  days: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    docType,
    status: "APPROVED",
    driverId: "11111111-1111-4111-8111-111111111111",
    vehicleId: null,
    issueDate: "2024-01-10T00:00:00.000Z",
    expiryDate: new Date(FIXED_NOW.getTime() + days * MS_PER_DAY).toISOString(),
    fileKey: `documents/${id}.pdf`,
    fileMimeType: "application/pdf",
    fileSizeBytes: 120_000,
    reviewerId: null,
    reviewedAt: null,
    rejectionReason: null,
    downloadUrl: `https://files.test/${id}.pdf`,
    createdAt: "2025-01-10T00:00:00.000Z",
    updatedAt: "2025-01-10T00:00:00.000Z",
    ...overrides,
  };
}

async function serveDocuments(page: Page, items: unknown[]): Promise<void> {
  await page.route("**/compliance/documents**", (route) =>
    route.fulfill(
      fulfillJson({
        items,
        total: items.length,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    ),
  );
}

async function openDocs(
  page: Page,
  options: { fontScale?: number } = {},
): Promise<void> {
  await signInAsDriver(page, options);
  await page.getByRole("tab", { name: /Docs/ }).click();
  await page.getByRole("heading", { name: "Compliance" }).waitFor();
}

const allValid = [
  documentIn("a", "DRIVER_LICENCE", 400),
  documentIn("b", "VEHICLE_REGO", 180),
  documentIn("c", "PUBLIC_LIABILITY", 300),
  documentIn("d", "TRAILER_REGO", 250),
  documentIn("e", "DANGEROUS_GOODS", 500),
];

const withAttention = [
  documentIn("a", "DRIVER_LICENCE", 400),
  documentIn("b", "VEHICLE_REGO", 180),
  documentIn("c", "PUBLIC_LIABILITY", 32),
  documentIn("d", "TRAILER_REGO", 5),
  documentIn("e", "DANGEROUS_GOODS", 500, {
    status: "REJECTED",
    rejectionReason: "The photo is blurry. Upload a sharper one.",
    createdAt: "2026-11-25T00:00:00.000Z",
  }),
];

const oneMissing = [
  documentIn("a", "DRIVER_LICENCE", 400),
  documentIn("b", "VEHICLE_REGO", 180),
];

const twoMissing = [documentIn("a", "DRIVER_LICENCE", 32)];

const LONG_REASON =
  "The photo is blurry and the expiry date is cut off at the bottom. " +
  "Take it again on a flat surface with good light, make sure all four " +
  "corners of the licence are in the frame and upload the sharper photo.";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`docs @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows valid documents with no banner", async ({ page }) => {
      await serveDocuments(page, allValid);
      await openDocs(page);

      await expect(page.getByText("Driver Licence")).toBeVisible();
      await expect(page.getByText("Valid")).toHaveCount(5);
      await expect(page.getByText(/need.* attention/)).toHaveCount(0);
      await expect(page.getByText("How alerts work")).toBeVisible();
      await expectFullPageScreenshot(page, `docs-valid-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("says the time left in months and years", async ({ page }) => {
      await serveDocuments(page, [
        documentIn("a", "DRIVER_LICENCE", 150),
        documentIn("b", "VEHICLE_REGO", 395),
        documentIn("c", "PUBLIC_LIABILITY", 335),
      ]);
      await openDocs(page);

      await expect(page.getByText("in 5 mo", { exact: true })).toBeVisible();
      await expect(page.getByText("in 11 mo", { exact: true })).toBeVisible();
      await expect(
        page.getByText("in 1 yr 1 mo", { exact: true }),
      ).toBeAttached();
      await expectFullPageScreenshot(page, `docs-months-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows the banner and the cards that need attention", async ({
      page,
    }) => {
      await serveDocuments(page, withAttention);
      await openDocs(page);

      await expect(page.getByText("3 documents need attention")).toBeVisible();
      await expect(page.getByText("5 days").first()).toBeVisible();
      await expect(page.getByText("Rejected")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Upload renewed document" }),
      ).toHaveCount(2);
      await expect(
        page.getByRole("button", { name: "Upload again" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `docs-attention-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows a required document that is missing", async ({ page }) => {
      await serveDocuments(page, oneMissing);
      await openDocs(page);

      await expect(page.getByText("Public Liability · Missing")).toBeVisible();
      await expect(page.getByText("1 document needs attention")).toBeVisible();
      await expectFullPageScreenshot(page, `docs-missing-one-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows two missing documents next to one that expires", async ({
      page,
    }) => {
      await serveDocuments(page, twoMissing);
      await openDocs(page);

      await expect(page.getByText("3 documents need attention")).toBeVisible();
      await expect(page.getByText(/· Missing$/)).toHaveCount(2);
      await expectFullPageScreenshot(page, `docs-missing-two-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows the rest of the screen below two missing documents", async ({
      page,
    }) => {
      await serveDocuments(page, twoMissing);
      await openDocs(page);

      await page.getByText("How alerts work").scrollIntoViewIfNeeded();
      await expect(page.getByText("How alerts work")).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `docs-missing-two-scrolled-${vp.name}.png`,
      );
    });

    test("opens the upload form with the missing type chosen", async ({
      page,
    }) => {
      await serveDocuments(page, oneMissing);
      await openDocs(page);

      await page
        .getByRole("button", { name: "Add document: Public Liability" })
        .click();

      await expect(page).toHaveURL(/documents\/new\?type=PUBLIC_LIABILITY/);
      await expect(
        page.getByRole("button", { name: "Change type" }),
      ).toBeVisible();
    });

    test("fits a missing document with the letter at 130%", async ({
      page,
    }) => {
      await serveDocuments(page, oneMissing);
      await openDocs(page, { fontScale: 1.3 });

      await expect(page.getByText("Public Liability · Missing")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `docs-missing-one-130-${vp.name}.png`,
      );
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("fits a rejection reason three times longer than expected", async ({
      page,
    }) => {
      await serveDocuments(page, [
        documentIn("a", "DRIVER_LICENCE", 400, {
          status: "REJECTED",
          rejectionReason: LONG_REASON,
          createdAt: "2026-11-25T00:00:00.000Z",
        }),
      ]);
      await openDocs(page);

      await expect(page.getByText(/four corners/)).toBeVisible();
      await expectFullPageScreenshot(page, `docs-long-text-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("invites to add the first document when there are none", async ({
      page,
    }) => {
      await serveDocuments(page, []);
      await openDocs(page);

      await expect(page.getByText("No documents yet")).toBeVisible();
      await expectFullPageScreenshot(page, `docs-empty-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows the empty state below the missing documents", async ({
      page,
    }) => {
      await serveDocuments(page, []);
      await openDocs(page);

      const add = page.getByRole("button", { name: "Add your first document" });
      await add.scrollIntoViewIfNeeded();
      await expect(add).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `docs-empty-scrolled-${vp.name}.png`,
      );
    });

    test("shows the error with Try again, and recovers", async ({ page }) => {
      await page.route("**/compliance/documents**", (route) =>
        route.fulfill(fulfillJson({ message: "boom" }, 500)),
      );
      await openDocs(page);

      await expect(
        page
          .getByTestId("compliance-scroll")
          .getByRole("button", { name: "Try again" }),
      ).toBeVisible({ timeout: QUERY_RETRIES_MS });
      await expectFullPageScreenshot(page, `docs-error-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);

      await serveDocuments(page, allValid);
      await page
        .getByTestId("compliance-scroll")
        .getByRole("button", { name: "Try again" })
        .click();
      await expect(page.getByText("Driver Licence")).toBeVisible();
    });

    test("says the account has no permission on a 403", async ({ page }) => {
      await page.route("**/compliance/documents**", (route) =>
        route.fulfill(fulfillJson({ message: "no" }, 403)),
      );
      await openDocs(page);

      await expect(
        page.getByText(/Your account cannot see this/),
      ).toBeVisible();
      await expect(page.getByText(/No signal/)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(
        0,
      );
      await expectFullPageScreenshot(page, `docs-forbidden-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("shows a neutral label for a status the contract does not declare", async ({
      page,
    }) => {
      await serveDocuments(page, [
        documentIn("a", "DRIVER_LICENCE", 400),
        documentIn("c", "PUBLIC_LIABILITY", 100, { status: "ARCHIVED" }),
      ]);
      await openDocs(page);

      await expect(page.getByText("Status unknown")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `docs-unknown-status-${vp.name}.png`,
      );
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("keeps the Status unknown badge off the document name at 130%", async ({
      page,
    }) => {
      await serveDocuments(page, [
        documentIn("a", "DRIVER_LICENCE", 400),
        documentIn("c", "PUBLIC_LIABILITY", 100, { status: "ARCHIVED" }),
      ]);
      await openDocs(page, { fontScale: 1.3 });

      const badge = await page.getByText("Status unknown").boundingBox();
      const name = await page.getByText("Public Liability").boundingBox();
      expect(badge).not.toBeNull();
      expect(name).not.toBeNull();
      const overlaps =
        badge!.x < name!.x + name!.width &&
        name!.x < badge!.x + badge!.width &&
        badge!.y < name!.y + name!.height &&
        name!.y < badge!.y + badge!.height;
      expect(overlaps).toBe(false);
      await page.getByText("Public Liability").scrollIntoViewIfNeeded();
      await expect(page.getByText("Status unknown")).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `docs-unknown-status-130-${vp.name}.png`,
      );
    });

    test("fits the cards with the letter at 130%", async ({ page }) => {
      await serveDocuments(page, withAttention);
      await openDocs(page, { fontScale: 1.3 });

      await expect(page.getByText("Rejected")).toBeVisible();
      await expectFullPageScreenshot(page, `docs-130-${vp.name}.png`);
      await expectDriverErgonomics(page);
      await expectNoAxeViolations(page);
    });

    test("fits the empty state with the letter at 130%", async ({ page }) => {
      await serveDocuments(page, []);
      await openDocs(page, { fontScale: 1.3 });

      await expect(page.getByText("No documents yet")).toBeVisible();
      await expectFullPageScreenshot(page, `docs-empty-130-${vp.name}.png`);
      await expectDriverErgonomics(page);
    });
  });
}
