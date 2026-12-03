import type { Page, Route } from "@playwright/test";

import { expectNoAxeViolations } from "./app";
import { expectDriverErgonomics } from "./ergonomics";

// La query reintenta antes de rendirse: un error tarda en aparecer.
export const QUERY_RETRIES_MS = 30_000;

// Lo que cada estado de pantalla pasa en cada viewport (A-1 a A-4).
export async function expectScreenChecks(page: Page): Promise<void> {
  await expectNoAxeViolations(page);
  await expectDriverErgonomics(page);
}

// Una respuesta que nunca llega: la pantalla se queda en su skeleton.
export function hang(_route: Route): void {
  // Sin fulfill ni abort: el pedido queda abierto.
}

// Un fetch que rechaza, como un teléfono sin red.
export function noSignal(route: Route): Promise<void> {
  return route.abort("internetdisconnected");
}

// Textos tres veces más largos de lo esperado, para ver que nada se corta ni
// se sale de la pantalla (FR-008).
export function triple(text: string): string {
  return `${text} ${text} ${text}`;
}

// Va a una ruta de la app sin recargar: la sesión de web vive en memoria y un
// goto la perdería. Sirve para llegar a una pantalla cuya carga se quiere ver
// fallar sin pasar antes por una pantalla que ya dejó la orden en la caché.
export async function pushRoute(page: Page, path: string): Promise<void> {
  await page.evaluate((target) => {
    window.history.pushState(null, "", target);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}
