import { test, expect, type Locator, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  expectNoAxeViolations,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  setWebTracking,
  signInAsDriver,
  viewports,
  palletLines,
} from "./support/app";
import { mockEvidence } from "./support/evidence";
import { expectScreenChecks } from "./support/screen-states";
import { swipeNextStep } from "./support/swipe";

const MIN_TARGET = 60;

const atDelivery = {
  id: "o1",
  orderNumber: "TC-2026-00342",
  status: "AT_DELIVERY",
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
  driverPayoutCents: 33600,
  totalWeightKg: 2400,
  requiresTailLift: true,
  acceptedAt: "2026-11-26T21:42:00.000Z",
  cancellationReason: null,
  events: [
    {
      id: "e1",
      eventType: "STATUS_CHANGED",
      fromStatus: "IN_TRANSIT",
      toStatus: "AT_DELIVERY",
      actorId: driverAccount.id,
      actorRole: "DRIVER",
      notes: null,
      createdAt: "2026-11-27T01:10:00.000Z",
    },
  ],
};

// 1x1 PNG: la foto del borrador sembrado.
const PHOTO_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const DRAFTS_KEY = "pod-drafts.json";

function seededDraft() {
  return {
    state: {
      drafts: {
        [`${driverAccount.id}:${atDelivery.id}`]: {
          driverId: driverAccount.id,
          orderId: atDelivery.id,
          step: "signature",
          photo: {
            uri: PHOTO_URI,
            mimeType: "image/jpeg",
            capturedAt: "2026-11-26T23:46:00.000Z",
          },
          signature: null,
          receiverName: "",
          receiverRole: "",
          notes: "",
          expiresAt: null,
        },
      },
    },
    version: 0,
  };
}

async function openSignatureStep(
  page: Page,
  fontScale?: number,
): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: DRAFTS_KEY, value: JSON.stringify(seededDraft()) },
  );
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    const body = pathname.endsWith(`/orders/${atDelivery.id}`)
      ? atDelivery
      : { items: [atDelivery], total: 1, page: 1, limit: 100, totalPages: 1 };
    return route.fulfill(fulfillJson(body));
  });
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  // Sin esto `**/orders**` contesta la evidencia con una orden, no una lista.
  await mockEvidence(page);
  await signInAsDriver(page, { fontScale });
  await page.getByTestId(`order-card-${atDelivery.id}`).click();
  await swipeNextStep(page, "Complete delivery");
  await expect(page.getByText("Customer signature")).toBeVisible();
}

// El contenido del paso 2 hace scroll por dentro: lo de abajo (el error del
// nombre, el rol, la fila de ubicación) queda fuera del primer pantallazo.
async function scrollToBottom(page: Page, last: Locator): Promise<void> {
  await last.scrollIntoViewIfNeeded();
  await page.getByTestId("signature-scroll").evaluate((element) => {
    // react-native-web pisa scrollTo con la firma (y, x, animated).
    element.scrollTop = element.scrollHeight;
  });
}

const NEAR_DELIVERY = { lat: -37.9205, lng: 145.2 };
const FAR_FROM_DELIVERY = { lat: -37.8, lng: 144.78 };

async function signWithMouse(page: Page): Promise<void> {
  const box = await page.getByLabel("Signature pad").boundingBox();
  if (box === null) throw new Error("The signature pad is not visible");
  await page.mouse.move(box.x + 30, box.y + 90);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 40, { steps: 6 });
  await page.mouse.move(box.x + 200, box.y + 110, { steps: 6 });
  await page.mouse.up();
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
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`POD signature step @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the photo, the empty pad, the fields and the footer", async ({
      page,
    }) => {
      await openSignatureStep(page);

      await expect(page.getByLabel("Photo, done")).toBeVisible();
      await expect(page.getByLabel("Signature, current step")).toBeVisible();
      await expect(page.getByText("Photo captured")).toBeVisible();
      await expect(page.getByText("10:46 AM · Mulgrave VIC")).toBeVisible();
      await expect(page.getByLabel("Signature pad")).toBeVisible();
      await expect(page.getByLabel("Receiver's name")).toBeVisible();
      await expect(page.getByLabel("Role or title (optional)")).toBeAttached();
      await expect(
        page.getByText("$336.00 to payout", { exact: false }),
      ).toBeVisible();
      await expect(
        page.getByText("Order TC-2026-00342 · 6 pallets", { exact: false }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-signature-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("draws with the mouse and clears the stroke", async ({ page }) => {
      await openSignatureStep(page);

      await signWithMouse(page);
      await expect(page.getByText("Sign here")).toHaveCount(0);
      await expectFullPageScreenshot(page, `pod-signed-${vp.name}.png`);
      await expectNoAxeViolations(page);

      await page.getByRole("button", { name: "Clear" }).click();
      await expect(page.getByText("Sign here")).toBeVisible();
    });

    test("shows the errors when the driver tries to continue empty", async ({
      page,
    }) => {
      await openSignatureStep(page);

      await swipeNextStep(page, "Complete delivery");

      await expect(page.getByText("Ask the receiver to sign")).toBeVisible();
      await expect(
        page.getByText("Enter the name of the person who signs"),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-errors-${vp.name}.png`);
      await expectNoAxeViolations(page);
    });

    test("shows the name error and the role field at the bottom", async ({
      page,
    }) => {
      await openSignatureStep(page);

      await swipeNextStep(page, "Complete delivery");
      await scrollToBottom(page, page.getByLabel("Role or title (optional)"));

      await expect(
        page.getByText("Enter the name of the person who signs"),
      ).toBeInViewport();
      await expect(
        page.getByLabel("Role or title (optional)"),
      ).toBeInViewport();
      await expectFullPageScreenshot(page, `pod-errors-bottom-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("shows the verified location row at the bottom", async ({ page }) => {
      await setWebTracking(page, { position: NEAR_DELIVERY });
      await openSignatureStep(page);

      await expect(page.getByText("Location verified")).toBeAttached();
      await scrollToBottom(page, page.getByText(/Within \d+ m/));

      await expect(page.getByText("Location verified")).toBeInViewport();
      await expect(page.getByText(/Within \d+ m/)).toBeInViewport();
      await expectFullPageScreenshot(page, `pod-location-near-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("shows the far location row at the bottom", async ({ page }) => {
      await setWebTracking(page, { position: FAR_FROM_DELIVERY });
      await openSignatureStep(page);

      await expect(page.getByText("Check the location")).toBeAttached();
      await scrollToBottom(page, page.getByText(/km from the delivery/));

      await expect(
        page.getByText(/km from the delivery address/),
      ).toBeInViewport();
      await expectFullPageScreenshot(page, `pod-location-far-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
    });

    test("moves to step 3 with a signature and a name", async ({ page }) => {
      await openSignatureStep(page);

      await signWithMouse(page);
      await page.getByLabel("Receiver's name").fill("Sarah Mitchell");
      await swipeNextStep(page, "Complete delivery");

      await expect(page.getByLabel("Confirm, current step")).toBeVisible();
    });

    test("shows the step at 130% font size", async ({ page }) => {
      await openSignatureStep(page, 1.3);

      await expect(page.getByText("Customer signature")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-signature-130-${vp.name}.png`);
      await expectScreenChecks(page);
    });
  });
}
