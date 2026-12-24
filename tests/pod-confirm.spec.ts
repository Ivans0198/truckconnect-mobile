import { test, expect, type Page } from "@playwright/test";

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
import { mockEvidence } from "./support/evidence";
import { expectScreenChecks, hang } from "./support/screen-states";
import { swipeNextStep } from "./support/swipe";

const MIN_TARGET = 60;
const NOTE = "Left at bay 4, two pallets wrapped again.";
const UPLOAD_URL = "https://r2.test/pod-upload";
const DRAFTS_KEY = "pod-drafts.json";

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
      createdAt: "2026-11-26T23:32:00.000Z",
    },
  ],
};

// 1x1 PNG: la foto y la firma del borrador sembrado.
const IMAGE_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

// Una firma de prueba: trazos oscuros sobre fondo claro, no la foto.
const SIGNATURE_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAAB4CAAAAABtfpD8AAADUklEQVR42u3cW5bbIBAEUFZS+98lOfnJyYwBdRUNRlLxmWgMfYV4NLJLdQmXYgJjGctYxjKWsUxgLGMZy1jGMpYJjGUsYxnLWMYygbGMZSxjGctYJjCWse6Ehb/FWHErYzFYMJaxcrFgrMJaBbQea7oA67k90FgLsICw1nMHt8JbGSsPi5gJ8sqe+hQsHIe1qcLCNea6UcTzmm21vMLC3bjDsXAgFpKmgnSrxTWSWJddC/uxcBTW/+3gsLDbam2VhbO6fA5/zgQvx7roWr+mzQ1a/yraoLUEa+PSBx+Tz8I6C2k1RviYCZiWK4H+AFquVUircdf6nArAxi13rA270hVYUsulboHWELGOS8VCdHQDaUU/uK3GfQmrUTmJBdIqHin6WPgGVqvqKyxlFJKWSujeyVmtzkfIWLi+mDvhoLXaF89r9T9BwKpjLGGCkxaWvUsntUa3rAjTeeej0MNC/FaC742p2a1x/y7C0if+z1wemop0cJ2KdTkYKFiVxQLRRchMf1ouMDJupmPRy3K091PcH832rdgUU5QNCMIuiKV0mpMolAFLGrais3GRNmvxOTKKxYUavwd5UplYFxM5FRTmnzL6kDNy+QwW4uMbuJDGbaeOLzMXw0VLmcR3jKFpi+oYWWe9/L6haOklYrGuRT34v4SVmLjDmsICQ0L2EEAbBal+Sy4xRKxKpASvmszFKuwekUPVx4oeeQUuv2oyFSukLFkKVRcruiyM5Jqr2kNGsWrZlhmpCaxKZJDlHtJf3Su5qUmpTViD5A20nsHvjxOoeljxux54Chsx0okYqJkqdEpeDp6469IIV4Wdm5yoypLajQUh39RIoyan9PZhhV7aar+Jk5w/EVPFs1jUeMJn+NQTLznetIPqIltV4kXTxpuWchpTCDLr3HUaC9yphHT28o2XepOxKoM19zCdYdXHqmux1GHnSKz8aSZlkK63xaobsY74xufU7zpAW17e9vtixtqFRcZ/+y8iJmHdZ5C+C9btv5Y/+cM97/qxhxysaixj5WK962eijLUR61Xl3VgYlSdjIbvcBQsnlG9g4eyybsx6UOBZA/wrAj8W68lLh1cE7nWWsYxlLGO5GMtYxjKWsYzlYixjGctYxjKWi7GU8gdQthilhuUGdAAAAABJRU5ErkJggg==";

function seededDraft(receiverRole: string) {
  return {
    state: {
      drafts: {
        [`${driverAccount.id}:${atDelivery.id}`]: {
          driverId: driverAccount.id,
          orderId: atDelivery.id,
          step: "confirm",
          photo: {
            uri: IMAGE_URI,
            mimeType: "image/jpeg",
            capturedAt: "2026-11-26T23:46:00.000Z",
          },
          signature: {
            uri: SIGNATURE_URI,
            mimeType: "image/png",
            capturedAt: "2026-11-26T23:47:00.000Z",
          },
          receiverName: "Sarah Mitchell",
          receiverRole,
          notes: "",
          expiresAt: null,
        },
      },
    },
    version: 0,
  };
}

const delivered = {
  ...atDelivery,
  status: "DELIVERED",
  deliveredAt: "2026-11-26T23:48:00.000Z",
};

type Mocks = {
  register?: number;
  hold?: Promise<void>;
  // La orden que el back devuelve al leerla; por defecto, la de AT_DELIVERY.
  order?: Record<string, unknown>;
  // Con un código, el back ya no deja leer la orden (reasignada: 403 o 404).
  orderStatus?: number;
};

// El back del POD: la URL prefirmada, el PUT a R2 y el registro. `register`
// cambia el estado con el que responde el registro; `hold` lo retiene hasta
// que el test lo suelte, para ver la pantalla "Sending...".
async function mockPodApi(page: Page, mocks: Mocks = {}): Promise<void> {
  await page.route("**/orders/*/pod/upload-url", async (route) => {
    const { asset } = route.request().postDataJSON() as { asset: string };
    await route.fulfill(
      fulfillJson(
        {
          uploadUrl: UPLOAD_URL,
          fileKey: `pod/${asset}`,
          expiresInSeconds: 900,
        },
        201,
      ),
    );
  });
  await page.route(`${UPLOAD_URL}**`, (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  await page.route("**/orders/*/pod", async (route) => {
    await mocks.hold;
    const status = mocks.register ?? 200;
    await route.fulfill(
      fulfillJson(status === 200 ? delivered : { message: "no" }, status),
    );
  });
}

async function openConfirmStep(
  page: Page,
  options: { role?: string; mocks?: Mocks; fontScale?: number } = {},
): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    {
      key: DRAFTS_KEY,
      value: JSON.stringify(seededDraft(options.role ?? "Receiving manager")),
    },
  );
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    const current = options.mocks?.order ?? atDelivery;
    if (
      options.mocks?.orderStatus !== undefined &&
      pathname.endsWith(`/orders/${atDelivery.id}`)
    )
      return route.fulfill(
        fulfillJson({ message: "Not found" }, options.mocks.orderStatus),
      );
    const body = pathname.endsWith(`/orders/${atDelivery.id}`)
      ? current
      : { items: [current], total: 1, page: 1, limit: 100, totalPages: 1 };
    return route.fulfill(fulfillJson(body));
  });
  await mockPodApi(page, options.mocks);
  await mockEvidence(page);
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  await signInAsDriver(page, { fontScale: options.fontScale });
  await page.getByTestId(`order-card-${atDelivery.id}`).click();
  await swipeNextStep(page, "Complete delivery");
  await expect(page.getByText("Review & confirm")).toBeVisible();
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

// Manda el POD con el back caído (queda en la cola), y luego el back lo
// rechaza con la orden en el estado dado; se simula volver la red.
async function queueThenReject(
  page: Page,
  mocks: Mocks,
  orderAfter: Record<string, unknown>,
  gone = false,
): Promise<void> {
  await openConfirmStep(page, { mocks });
  mocks.register = 503;
  await submitButton(page).click();
  await expect(
    page.getByText("Saved. It will sync when you're back online"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to Home" }).click();
  await page.getByTestId(`order-card-${atDelivery.id}`).click();
  mocks.register = 409;
  mocks.order = orderAfter;
  if (gone) mocks.orderStatus = 404;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
  });
}

const submitButton = (page: Page) =>
  page.getByRole("button", { name: "Submit & Mark Delivered" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`POD confirm step @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shows the summary, the proof, the notes and the earnings", async ({
      page,
    }) => {
      await openConfirmStep(page);

      await expect(page.getByLabel("Photo, done")).toBeVisible();
      await expect(page.getByLabel("Signature, done")).toBeVisible();
      await expect(page.getByLabel("Confirm, current step")).toBeVisible();
      await expect(page.getByText("Delivered to Mulgrave")).toBeVisible();
      await expect(
        page.getByText("10:32 AM", { exact: true }).last(),
      ).toBeVisible();
      await expect(page.getByText("10:46 AM · 14 min")).toBeVisible();
      await expect(page.getByText("Receiving manager")).toBeVisible();
      await expect(page.getByText("Proof of delivery")).toBeVisible();
      await expect(page.getByLabel("Delivery notes")).toBeAttached();
      await expect(page.getByText("$336.00")).toBeAttached();
      await expect(page.getByText(/paid on/i)).toHaveCount(0);
      await expect(submitButton(page)).toBeVisible();
      await expectFullPageScreenshot(page, `pod-confirm-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("shows the bottom of the step with the notes, the earnings and Edit signature", async ({
      page,
    }) => {
      await openConfirmStep(page);
      await page.getByLabel("Delivery notes").fill(NOTE);
      await expect(page.getByText(`${NOTE.length}/1000`)).toBeVisible();

      // El contenido del paso hace scroll por dentro: la captura de página
      // completa lo devolvería al inicio. react-native-web pisa scrollTo.
      await page.getByTestId("confirm-scroll").evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });

      await expect(page.getByText("Earnings for this order")).toBeInViewport();
      await expect(page.getByText("Delivery notes").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "← Edit signature" }),
      ).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-bottom-${vp.name}.png`,
        { fullPage: false },
      );
      await expectNoAxeViolations(page);
    });

    test("offers extra files behind Add more", async ({ page }) => {
      await openConfirmStep(page);
      const addMore = page.getByRole("button", { name: "Add more" });
      await addMore.scrollIntoViewIfNeeded();
      await expectFullPageScreenshot(page, `pod-extra-closed-${vp.name}.png`, {
        fullPage: false,
      });
      await addMore.click();
      const registered = page.waitForResponse(
        (response) =>
          response.url().endsWith("/evidence") &&
          response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Choose from gallery" }).click();
      await registered;

      // La miniatura pendiente se cambia por la del back y el botón se vuelve
      // a montar: se desplaza de nuevo hasta que quede quieto.
      const remove = page.getByRole("button", { name: "Remove photo 1" });
      await expect(async () => {
        await remove.scrollIntoViewIfNeeded();
        await page.waitForLoadState("networkidle");
        await expect(remove).toBeInViewport();
      }).toPass();
      await expectFullPageScreenshot(page, `pod-extra-open-${vp.name}.png`, {
        fullPage: false,
      });
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("says a POD waiting for its files is being sent", async ({ page }) => {
      await openConfirmStep(page);
      await page.route("**/orders/*/evidence/upload-url", hang);
      await page.getByRole("button", { name: "Add more" }).click();
      await page.getByRole("button", { name: "Choose from gallery" }).click();
      // La foto entra a la cola de forma asíncrona: sin esperar la miniatura,
      // el POD podía salir sin nada delante.
      await expect(
        page.getByRole("button", { name: "Remove photo 1" }),
      ).toBeAttached();

      await submitButton(page).click();

      await expect(
        page.getByText("Saved. It will be sent shortly"),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-sending-${vp.name}.png`);
      await expectScreenChecks(page);
    });

    test("says an extra file was not accepted", async ({ page }) => {
      await openConfirmStep(page);
      await page.route("**/orders/*/evidence/upload-url", (route) =>
        route.fulfill(fulfillJson({ message: "The file is too large" }, 400)),
      );
      await page.getByRole("button", { name: "Add more" }).click();
      await page.getByRole("button", { name: "Choose from gallery" }).click();

      const notice = page
        .getByTestId("confirm-scroll")
        .getByText("a delivery photo or document was not accepted", {
          exact: false,
        });
      await notice.scrollIntoViewIfNeeded();
      await expect(notice).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `pod-extra-rejected-${vp.name}.png`,
        {
          fullPage: false,
        },
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("leaves the Role row out when there is no role", async ({ page }) => {
      await openConfirmStep(page, { role: "" });

      await expect(page.getByText("Signed by")).toBeVisible();
      await expect(page.getByText("Role", { exact: true })).toHaveCount(0);
      await expectFullPageScreenshot(
        page,
        `pod-confirm-no-role-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("opens the photo full size", async ({ page }) => {
      await openConfirmStep(page);

      await page
        .getByRole("button", { name: "View the photo full size" })
        .click();

      await expect(
        page.getByLabel("The delivery photo, full size"),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-confirm-photo-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await page.getByRole("button", { name: "Close photo" }).click();
      await expect(
        page.getByLabel("The delivery photo, full size"),
      ).toHaveCount(0);
    });

    test("sends the POD and shows the confirmation", async ({ page }) => {
      let release: () => void = () => undefined;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await openConfirmStep(page, { mocks: { hold } });

      await submitButton(page).click();

      await expect(page.getByText("Sending...")).toBeVisible();
      await expect(submitButton(page)).toBeDisabled();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-sending-${vp.name}.png`,
      );
      release();
      await expect(page.getByText("Delivery complete")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back to Home" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-confirm-done-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("explains a rejection and keeps the draft", async ({ page }) => {
      await openConfirmStep(page, { mocks: { register: 403 } });

      await submitButton(page).click();

      await expect(page.getByText(/not assigned to you/)).toBeVisible();
      await expect(submitButton(page)).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Back to order" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back to Home" }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-rejected-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("saves the POD in the queue when the failure can be retried", async ({
      page,
    }) => {
      await openConfirmStep(page, { mocks: { register: 503 } });

      await submitButton(page).click();

      await expect(
        page.getByText("Saved. It will sync when you're back online"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back to Home" }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `pod-confirm-queued-${vp.name}.png`);
      await expectNoAxeViolations(page);
      await expectTargetsAtLeast60(page);
    });

    test("shows the queued order on Home as Delivered with Pending sync", async ({
      page,
    }) => {
      await openConfirmStep(page, { mocks: { register: 503 } });
      await submitButton(page).click();
      await page.getByRole("button", { name: "Back to Home" }).click();

      const card = page.getByTestId(`order-card-${atDelivery.id}`);
      await expect(card.getByText("Delivered")).toBeVisible();
      await expect(card.getByText("Pending sync")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-pending-home-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("tells the driver the POD was not accepted while the order is still at delivery", async ({
      page,
    }) => {
      await queueThenReject(page, {}, atDelivery);

      await expect(
        page.getByText(/your proof of delivery was not accepted/),
      ).toBeVisible();
      const noticeText = page.getByText(
        /your proof of delivery was not accepted/,
      );
      const noticeBox = await noticeText.boundingBox();
      const headerBox = await page
        .getByText("Active order", { exact: true })
        .boundingBox();
      expect(noticeBox!.y).toBeGreaterThanOrEqual(
        headerBox!.y + headerBox!.height,
      );
      const surround = await noticeText.evaluate((node) => {
        // The banner's parent is the content that surrounds it.
        let el = node.parentElement?.parentElement ?? null;
        while (
          el &&
          getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)"
        )
          el = el.parentElement;
        return el ? getComputedStyle(el).backgroundColor : "";
      });
      expect(surround).not.toBe("rgb(242, 242, 242)");
      await expectFullPageScreenshot(
        page,
        `pod-confirm-notice-retry-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);

      await swipeNextStep(page, "Complete delivery");
      await expect(page.getByText("Review & confirm")).toBeVisible();
      await expect(page.getByLabel("Photo, done")).toBeVisible();
      await expect(page.getByLabel("Signature, done")).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-restored-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("tells the driver the files are kept 7 days when the order was cancelled", async ({
      page,
    }) => {
      await queueThenReject(
        page,
        {},
        {
          ...atDelivery,
          status: "CANCELLED",
          cancellationReason: "Customer closed the dock",
        },
      );

      await expect(
        page.getByText(/kept on this phone for 7 days/),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `pod-confirm-notice-held-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("tells the driver the files are kept 7 days when the order was reassigned", async ({
      page,
    }) => {
      await queueThenReject(page, {}, atDelivery, true);

      await expect(
        page.getByText("This order is no longer assigned to you"),
      ).toBeVisible();
      await expect(
        page.getByText(/kept on this phone for 7 days/),
      ).toBeVisible();
      const noticeBox = await page
        .getByText(/kept on this phone for 7 days/)
        .boundingBox();
      const headingBox = await page
        .getByText("This order is no longer assigned to you")
        .boundingBox();
      expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(
        headingBox!.y,
      );
      await expectFullPageScreenshot(
        page,
        `pod-confirm-notice-unavailable-${vp.name}.png`,
      );
      await expectNoAxeViolations(page);
    });

    test("shows the step at 130% font size", async ({ page }) => {
      await openConfirmStep(page, { fontScale: 1.3 });

      await expect(page.getByText("Review & confirm")).toBeVisible();
      await expectFullPageScreenshot(page, `pod-confirm-130-${vp.name}.png`);
      await expectScreenChecks(page);
    });
  });
}
