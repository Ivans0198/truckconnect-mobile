import { expect, type Page } from "@playwright/test";

import { APP_URL } from "./app";

// Los mismos umbrales que src/theme/tokens.ts (TOUCH_TARGET_MIN y
// fontSize.body); aquí no se importan porque Playwright no resuelve el alias @/.
const MIN_TARGET = 60;
const MIN_TEXT_PX = 16;
const INTERACTIVE_ROLES = [
  "button",
  "link",
  "tab",
  "radio",
  "checkbox",
  "switch",
];

type Violation = string;

// Se mide dentro del navegador: el tamaño calculado y la caja de cada nodo.
async function collectViolations(page: Page): Promise<Violation[]> {
  return page.evaluate(
    ({ minTarget, minText, roles }) => {
      const found: string[] = [];
      const isVisible = (el: Element): boolean => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
          box.width > 0 &&
          box.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };
      const nameOf = (el: Element): string =>
        (
          el.getAttribute("aria-label") ??
          el.textContent ??
          el.tagName.toLowerCase()
        )
          .trim()
          .slice(0, 40);

      const selector = roles
        .map((role) => `[role="${role}"]`)
        .concat([
          "button",
          "a[href]",
          "input[type=checkbox]",
          "input[type=radio]",
        ])
        .join(",");
      for (const el of Array.from(document.querySelectorAll(selector))) {
        if (!isVisible(el)) continue;
        const box = el.getBoundingClientRect();
        if (box.width < minTarget || box.height < minTarget) {
          found.push(
            `target "${nameOf(el)}" is ${Math.round(box.width)}x${Math.round(box.height)}px, needs ${minTarget}x${minTarget}`,
          );
        }
      }

      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (parent === null || !(node.textContent ?? "").trim()) continue;
        if (!isVisible(parent) || parent.closest("[data-caption]")) continue;
        const size = parseFloat(getComputedStyle(parent).fontSize);
        if (size < minText) {
          found.push(
            `text "${(node.textContent ?? "").trim().slice(0, 40)}" is ${size}px, needs ${minText}px (or [data-caption])`,
          );
        }
      }

      const scrollWidth = document.documentElement.scrollWidth;
      if (scrollWidth > window.innerWidth) {
        found.push(
          `horizontal scroll: document is ${scrollWidth}px wide, viewport is ${window.innerWidth}px`,
        );
      }
      return found;
    },
    { minTarget: MIN_TARGET, minText: MIN_TEXT_PX, roles: INTERACTIVE_ROLES },
  );
}

/** Falla con la lista completa de lo que no cumple, no con el primero. */
export async function expectDriverErgonomics(page: Page): Promise<void> {
  const violations = await collectViolations(page);
  expect(
    violations,
    `Driver ergonomics violations:\n${violations.join("\n")}`,
  ).toEqual([]);
}

/** Es el helper de home.spec.ts: solo los botones, con el mismo umbral. */
export async function expectTargetsAtLeast60(page: Page): Promise<void> {
  const buttons = page.getByRole("button");
  const count = await buttons.count();
  for (let index = 0; index < count; index += 1) {
    const box = await buttons.nth(index).boundingBox();
    if (box === null) continue;
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET);
  }
}

/** Abre `path` con la letra de la app escalada (`?fontScale=`, tope 1.3). */
export async function openAt(
  page: Page,
  path: string,
  { fontScale }: { fontScale?: number } = {},
): Promise<void> {
  const url = new URL(path, APP_URL);
  if (fontScale !== undefined) {
    url.searchParams.set("fontScale", String(fontScale));
  }
  await page.goto(url.toString());
}
