import { test, expect, type Page } from "@playwright/test";

import { expectDriverErgonomics } from "./support/ergonomics";

async function render(page: Page, html: string): Promise<void> {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.setContent(`<body style="margin:0">${html}</body>`);
}

const bigButton =
  '<button style="width:80px;height:80px;font-size:16px">Go</button>';

test.describe("expectDriverErgonomics", () => {
  test("passes a page that meets every rule", async ({ page }) => {
    await render(page, `${bigButton}<p style="font-size:16px">Hello</p>`);

    await expectDriverErgonomics(page);
  });

  test("fails a 40x40 button and names it", async ({ page }) => {
    await render(
      page,
      '<button style="width:40px;height:40px;font-size:16px">Save</button>',
    );

    await expect(expectDriverErgonomics(page)).rejects.toThrow(/Save/);
  });

  test("fails 14px text outside a caption", async ({ page }) => {
    await render(page, `${bigButton}<p style="font-size:14px">Small print</p>`);

    await expect(expectDriverErgonomics(page)).rejects.toThrow(/Small print/);
  });

  test("passes the same 14px text inside [data-caption]", async ({ page }) => {
    await render(
      page,
      `${bigButton}<p data-caption style="font-size:14px">Small print</p>`,
    );

    await expectDriverErgonomics(page);
  });

  test("fails when the page scrolls horizontally", async ({ page }) => {
    await render(
      page,
      `${bigButton}<div style="width:600px;height:10px"></div>`,
    );

    await expect(expectDriverErgonomics(page)).rejects.toThrow(
      /horizontal scroll/,
    );
  });

  test("lists every violation, not only the first", async ({ page }) => {
    await render(
      page,
      `<button style="width:40px;height:40px;font-size:16px">Save</button>
       <p style="font-size:14px">Small print</p>
       <div style="width:600px;height:10px"></div>`,
    );

    const error = await expectDriverErgonomics(page).catch(
      (caught: Error) => caught,
    );

    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toMatch(/Save/);
    expect(message).toMatch(/Small print/);
    expect(message).toMatch(/horizontal scroll/);
  });
});
