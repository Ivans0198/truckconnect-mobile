import { test, expect, type Page } from "@playwright/test";

import {
  FIXED_NOW,
  driverAccount,
  expectFullPageScreenshot,
  fulfillJson,
  mockDriverLogin,
  mockEmptyLists,
  mockWorkingFatigue,
  signInAsDriver,
  standAtSite,
  viewports,
  palletLines,
} from "./support/app";
import { evidenceRow, mockEvidence } from "./support/evidence";
import {
  expectScreenChecks,
  noSignal,
  QUERY_RETRIES_MS,
} from "./support/screen-states";
import { swipeNextStep } from "./support/swipe";

const BLOCKED = "Add a photo or document of the load to continue";

// La app vuelve a drenar la cola cuando regresa al frente: así un test no
// espera el temporizador de reintento.
async function returnToApp(page: Page): Promise<void> {
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
}

const order = {
  id: "o1",
  orderNumber: "TC-2026-00342",
  status: "LOADING",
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
  maxHeightM: 1.8,
  description: "Packaged groceries, chilled and ambient",
  requiresTailLift: true,
  acceptedAt: "2026-11-26T21:42:00.000Z",
  cancellationReason: null,
  events: [],
};

type Options = {
  rows?: ReturnType<typeof evidenceRow>[];
  denied?: ("camera" | "gallery")[];
  listFails?: boolean;
  status?: "AT_PICKUP" | "LOADING";
  picked?: { mimeType?: string; sizeBytes?: number; fails?: boolean };
};

async function openPickup(page: Page, options: Options = {}): Promise<void> {
  await standAtSite(page, { lat: order.pickupLat, lng: order.pickupLng });
  if (options.denied !== undefined) {
    await page.addInitScript((value) => {
      (
        globalThis as unknown as { __truckconnectDeniedMedia?: string[] }
      ).__truckconnectDeniedMedia = value;
    }, options.denied);
  }
  if (options.picked !== undefined) {
    await page.addInitScript((value) => {
      (
        globalThis as unknown as { __truckconnectPickedFile?: object }
      ).__truckconnectPickedFile = value;
    }, options.picked);
  }
  const served = { ...order, status: options.status ?? order.status };
  await page.route("**/orders**", (route) => {
    const { pathname } = new URL(route.request().url());
    const body = pathname.endsWith(`/orders/${order.id}`)
      ? served
      : { items: [served], total: 1, page: 1, limit: 100, totalPages: 1 };
    return route.fulfill(fulfillJson(body));
  });
  await mockEvidence(page, options.rows);
  if (options.listFails === true) {
    await page.route("**/orders/*/evidence", (route) =>
      route.fulfill(fulfillJson({}, 500)),
    );
  }
  await page.route("**/tracking/**", (route) =>
    route.fulfill(fulfillJson(null)),
  );
  await signInAsDriver(page);
  await page.getByTestId(`order-card-${order.id}`).click();
  await expect(page.getByText("Pickup evidence")).toBeVisible();
}

// La sección está bajo el primer pantallazo: se captura con el scroll puesto.
async function expectSectionScreenshot(
  page: Page,
  name: string,
): Promise<void> {
  await page.getByTestId("active-order-scroll").evaluate((element) => {
    const title = [...element.querySelectorAll('[role="heading"]')].find(
      (node) => node.textContent === "Pickup evidence",
    );
    title?.scrollIntoView({ block: "start" });
  });
  await expectFullPageScreenshot(page, name, { fullPage: false });
  await expectScreenChecks(page);
}

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await mockEmptyLists(page);
  await mockWorkingFatigue(page);
  await mockDriverLogin(page);
});

for (const vp of viewports) {
  test.describe(`pickup evidence @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("empty, with Depart to Delivery blocked", async ({ page }) => {
      await openPickup(page);

      await expect(page.getByText(BLOCKED)).toBeInViewport();
      await expect(button(page, "Depart to Delivery")).toBeDisabled();
      await expectSectionScreenshot(page, `evidence-empty-${vp.name}.png`);
    });

    test("with a photo and a document", async ({ page }) => {
      await openPickup(page, {
        rows: [evidenceRow("a"), evidenceRow("b", "application/pdf")],
      });

      await expect(button(page, "Remove document 1")).toBeVisible();
      await expect(page.getByText(BLOCKED)).toBeHidden();
      await expectSectionScreenshot(page, `evidence-files-${vp.name}.png`);
    });

    test("with a photo waiting to sync", async ({ page }) => {
      await openPickup(page);
      await page.route("**/orders/*/evidence/upload-url", noSignal);

      await button(page, "Choose from gallery").click();

      await expect(
        page.getByTestId("active-order-scroll").getByText("Pending sync"),
      ).toBeVisible();
      await expectSectionScreenshot(page, `evidence-pending-${vp.name}.png`);
    });

    test("camera explanation", async ({ page }) => {
      await openPickup(page);

      await button(page, "Take photo").click();

      await expect(button(page, "Continue")).toBeVisible();
      await expectSectionScreenshot(page, `evidence-rationale-${vp.name}.png`);
    });

    for (const source of ["camera", "gallery"] as const) {
      test(`${source} permission denied`, async ({ page }) => {
        await openPickup(page, { denied: [source] });

        if (source === "camera") {
          await button(page, "Take photo").click();
          await button(page, "Continue").click();
        } else {
          await button(page, "Choose from gallery").click();
        }

        const settings = button(page, "Open settings");
        await settings.scrollIntoViewIfNeeded();
        await expect(settings).toBeVisible();
        await expectFullPageScreenshot(
          page,
          `evidence-${source}-denied-${vp.name}.png`,
          { fullPage: false },
        );
        await expectScreenChecks(page);
      });
    }

    for (const [slug, picked, message] of [
      [
        "wrong-type",
        { mimeType: "image/gif" },
        "Use a JPEG, PNG, WebP, HEIC or PDF file.",
      ],
      [
        "too-large",
        { sizeBytes: 20_000_000 },
        "That file is larger than 10 MB.",
      ],
      ["failed", { fails: true }, "Could not add that file. Try again."],
    ] as const) {
      test(`a file that is not added, ${slug}`, async ({ page }) => {
        await openPickup(page, { picked });

        await button(page, "Choose from gallery").click();

        const problem = page.getByText(message);
        await problem.scrollIntoViewIfNeeded();
        await expect(problem).toBeInViewport();
        // El fallo del selector se registra con console.error y Expo web pone
        // encima su aviso de desarrollo, que no existe en la app.
        if (slug === "failed") {
          await page
            .locator("#error-toast")
            .evaluate((toast) => toast.remove());
        }
        await expectFullPageScreenshot(
          page,
          `evidence-${slug}-${vp.name}.png`,
          { fullPage: false },
        );
        await expectScreenChecks(page);
      });
    }

    test("a file the back does not accept", async ({ page }) => {
      await openPickup(page);
      await page.route("**/orders/*/evidence/upload-url", (route) =>
        route.fulfill(fulfillJson({ message: "The file is too large" }, 400)),
      );

      await button(page, "Choose from gallery").click();

      await expect(
        page
          .getByTestId("active-order-scroll")
          .getByText("a pickup photo or document was not accepted", {
            exact: false,
          }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `evidence-not-accepted-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);

      await page.getByRole("tab", { name: /Home/ }).click();
      await expect(
        page
          .getByTestId("home-list")
          .getByText("was not accepted", { exact: false }),
      ).toBeInViewport();
      await expectFullPageScreenshot(
        page,
        `evidence-notice-home-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("files lost behind a rejected step", async ({ page }) => {
      await openPickup(page, { status: "AT_PICKUP" });
      await page.route("**/orders/o1/status", noSignal);
      await swipeNextStep(page, "Start Loading");
      await button(page, "Choose from gallery").click();
      await expect(
        page.getByRole("button", { name: "Remove photo 1" }),
      ).toBeVisible();

      // Vuelve la señal y el back rechaza el paso que iba delante.
      await page.route("**/orders/o1/status", (route) =>
        route.fulfill(fulfillJson({ message: "no" }, 409)),
      );

      await returnToApp(page);

      await expect(
        page
          .getByTestId("active-order-scroll")
          .getByText("The photos or documents you added were not sent.", {
            exact: false,
          }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `evidence-lost-files-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("a removed file that could not be deleted", async ({ page }) => {
      await openPickup(page);
      // El registro responde 500: el archivo queda pendiente, ya subido.
      let isStored = false;
      await page.route("**/orders/*/evidence", (route) => {
        if (route.request().method() === "POST") {
          return route.fulfill(fulfillJson({}, 500));
        }
        const row = {
          ...evidenceRow("kept"),
          fileKey: "order-evidence/o1/new",
        };
        return route.fulfill(fulfillJson(isStored ? [row] : []));
      });
      const registered = page.waitForResponse(
        (response) =>
          response.url().endsWith("/evidence") &&
          response.request().method() === "POST",
      );
      await button(page, "Choose from gallery").click();
      await registered;

      // El back sí lo tenía y la orden ya salió: el borrado se rechaza.
      isStored = true;
      await page.route("**/orders/*/evidence/kept", (route) =>
        route.fulfill(fulfillJson({}, 409)),
      );
      await page.route("**/orders/o1", (route) =>
        route.fulfill(fulfillJson({ ...order, status: "IN_TRANSIT" })),
      );
      await button(page, "Remove photo 1").click();
      await returnToApp(page);

      await expect(
        page
          .getByTestId("active-order-scroll")
          .getByText("could not be deleted", { exact: false }),
      ).toBeVisible();
      await expectFullPageScreenshot(
        page,
        `evidence-not-deleted-${vp.name}.png`,
        { fullPage: false },
      );
      await expectScreenChecks(page);
    });

    test("the list cannot be loaded", async ({ page }) => {
      await openPickup(page, { listFails: true });

      await expect(button(page, "Try again")).toBeAttached({
        timeout: QUERY_RETRIES_MS,
      });
      await expectSectionScreenshot(page, `evidence-error-${vp.name}.png`);
    });

    test("a file that cannot be removed", async ({ page }) => {
      await openPickup(page, { rows: [evidenceRow("a")] });
      await page.route("**/orders/*/evidence/a", noSignal);

      await button(page, "Remove photo 1").click();

      await expect(
        page.getByText("No connection. The file was not removed."),
      ).toBeVisible();
      await expectSectionScreenshot(
        page,
        `evidence-remove-error-${vp.name}.png`,
      );
    });

    test("the back asks for evidence", async ({ page }) => {
      await openPickup(page, { rows: [evidenceRow("a")] });
      await page.route("**/orders/o1/status", (route) =>
        route.fulfill(
          fulfillJson(
            {
              statusCode: 422,
              message: "Add a pickup photo or document",
              code: "PICKUP_EVIDENCE_REQUIRED",
            },
            422,
          ),
        ),
      );

      await swipeNextStep(page, "Depart to Delivery");

      await expect(
        page.getByText(`${order.orderNumber} was not updated. ${BLOCKED}`, {
          exact: false,
        }),
      ).toBeVisible();
      await expectFullPageScreenshot(page, `evidence-rejected-${vp.name}.png`, {
        fullPage: false,
      });
      await expectScreenChecks(page);
    });
  });
}
