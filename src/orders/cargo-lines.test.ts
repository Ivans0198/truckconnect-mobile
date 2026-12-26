import { orderFixture } from "@/test/order-fixtures";

import { cargoParts, cargoText, spacesOf } from "./cargo-lines";
import type { Order } from "./types";

type Line = Order["cargoLines"][number];

function line(unit: Line["unit"], quantity: number, spaces?: number): Line {
  return {
    id: `line-${unit}-${quantity}`,
    unit,
    quantity,
    spaces: spaces ?? null,
    description: null,
  };
}

function orderWith(lines: Line[], extra: Partial<Order> = {}): Order {
  return { ...orderFixture, cargoLines: lines, ...extra };
}

describe("cargoParts", () => {
  it("names pallets, with the singular for one", () => {
    expect(cargoParts(orderWith([line("PALLET", 8)]))).toEqual(["8 pallets"]);
    expect(cargoParts(orderWith([line("PALLET", 1)]))).toEqual(["1 pallet"]);
  });

  it("adds up the lines of the same unit", () => {
    const order = orderWith([line("PALLET", 4), line("PALLET", 2)]);
    expect(cargoParts(order)).toEqual(["6 pallets"]);
  });

  it("shows cubic metres and items without inventing pallets", () => {
    const order = orderWith([line("CUBIC_METRE", 2.5), line("ITEM", 12)], {
      totalPallets: 0,
      totalSpaces: 0,
    });
    expect(cargoParts(order)).toEqual(["2.5 m³", "12 items"]);
    expect(cargoText(order)).not.toMatch(/pallet/i);
  });

  it("uses the singular for one item", () => {
    expect(cargoParts(orderWith([line("ITEM", 1)]))).toEqual(["1 item"]);
  });

  it("leaves loose kg to the order weight instead of repeating it", () => {
    const order = orderWith([line("KG", 120)], { totalPallets: 0 });
    expect(cargoParts(order)).toEqual([]);
  });

  it("falls back to totalPallets when the order has no lines", () => {
    expect(cargoParts(orderWith([], { totalPallets: 3 }))).toEqual([
      "3 pallets",
    ]);
  });

  it("reads an order cached before cargo lines existed", () => {
    const cached = { ...orderFixture, totalPallets: 5 } as Partial<Order>;
    delete cached.cargoLines;

    expect(cargoParts(cached as Order)).toEqual(["5 pallets"]);
  });

  it("never says 0 pallets", () => {
    expect(cargoParts(orderWith([], { totalPallets: 0 }))).toEqual([]);
  });
});

describe("cargoText", () => {
  it("joins the parts with commas", () => {
    const order = orderWith([line("PALLET", 4), line("ITEM", 3)]);
    expect(cargoText(order)).toBe("4 pallets, 3 items");
  });

  it("is a plain dash when there is nothing to name", () => {
    expect(cargoText(orderWith([], { totalPallets: 0 }))).toBe("Loose cargo");
  });
});

describe("spacesOf", () => {
  it("is null without pallets", () => {
    expect(spacesOf(orderWith([line("ITEM", 2)], { totalSpaces: 0 }))).toBe(
      null,
    );
  });

  it("is the order total when there are pallets", () => {
    expect(
      spacesOf(orderWith([line("PALLET", 4, 6)], { totalSpaces: 6 })),
    ).toBe(6);
  });
});
