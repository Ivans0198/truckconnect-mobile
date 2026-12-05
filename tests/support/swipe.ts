import { expect, type Page } from "@playwright/test";

const THUMB_CENTER_X = 8 + 30; // relleno de la pista + mitad del pulgar
const STEPS = 12;

type StepName = string | RegExp;

// Arrastra el pulgar del control de "Next step" de punta a punta con el
// mouse: down, varios move, up. `fraction` es cuánto del recorrido avanza
// (1 = hasta el final).
export async function swipeNextStep(
  page: Page,
  name: StepName,
  fraction = 1,
): Promise<void> {
  const control = page.getByRole("button", { name });
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  if (box === null) throw new Error("El control de Next step no tiene caja");
  const y = box.y + box.height / 2;
  const startX = box.x + THUMB_CENTER_X;
  const travel = box.width - 2 * 8 - 60;
  await page.mouse.move(startX, y);
  await page.mouse.down();
  for (let i = 1; i <= STEPS; i += 1) {
    await page.mouse.move(startX + (travel * fraction * i) / STEPS, y);
  }
  await page.mouse.up();
}

// Un toque suelto sobre el control, sin arrastrar.
export async function tapNextStep(page: Page, name: StepName): Promise<void> {
  await page.getByRole("button", { name }).click();
}
