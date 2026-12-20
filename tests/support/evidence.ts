import path from "node:path";
import type { Page } from "@playwright/test";

import { driverAccount, fulfillJson } from "./app";

const PHOTO_PATH = path.resolve("assets/test/pod-photo.jpg");
export const EVIDENCE_UPLOAD_URL = "https://r2.test/evidence-upload";

export function evidenceRow(
  id: string,
  fileMimeType = "image/jpeg",
  stage: "PICKUP" | "DELIVERY" = "PICKUP",
) {
  return {
    id,
    orderId: "o1",
    stage,
    driverId: driverAccount.id,
    fileKey: `order-evidence/o1/${id}`,
    fileMimeType,
    fileSizeBytes: 1000,
    latitude: null,
    longitude: null,
    downloadUrl: `https://r2.test/evidence/${id}`,
    createdAt: "2026-11-27T01:00:00.000Z",
  };
}

// El back de la evidencia. Va DESPUÉS de la ruta `**/orders**` de cada spec:
// en Playwright gana la última registrada.
export async function mockEvidence(
  page: Page,
  rows: ReturnType<typeof evidenceRow>[] = [],
): Promise<void> {
  await page.route("https://r2.test/evidence/**", (route) =>
    route.fulfill({ path: PHOTO_PATH, contentType: "image/jpeg" }),
  );
  // Recuerda lo registrado: la app vuelve a pedir la lista tras cada envío.
  const stored = [...rows];
  await page.route("**/orders/*/evidence", (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill(fulfillJson(stored));
    }
    const { stage } = route.request().postDataJSON() as { stage: "PICKUP" };
    const row = evidenceRow(`new-${stored.length}`, "image/jpeg", stage);
    stored.push(row);
    return route.fulfill(fulfillJson(row, 201));
  });
  await page.route("**/orders/*/evidence/upload-url", (route) =>
    route.fulfill(
      fulfillJson(
        {
          uploadUrl: EVIDENCE_UPLOAD_URL,
          fileKey: "order-evidence/o1/new",
          expiresInSeconds: 900,
        },
        201,
      ),
    ),
  );
  await page.route(EVIDENCE_UPLOAD_URL, (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
}
