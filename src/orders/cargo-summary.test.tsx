import { render, screen } from "@testing-library/react-native";

import { CargoSummary } from "./cargo-summary";
import type { Order } from "./types";

type Line = Order["cargoLines"][number];

function line(unit: Line["unit"], quantity: number): Line {
  return {
    id: `line-${unit}`,
    unit,
    quantity,
    spaces: null,
    description: null,
  };
}

async function renderSummary(
  totalPallets: number,
  totalWeightKg: number,
  requiresTailLift: boolean,
  extraLines: Line[] = [],
): Promise<void> {
  const cargoLines =
    totalPallets > 0
      ? [line("PALLET", totalPallets), ...extraLines]
      : extraLines;
  await render(
    <CargoSummary
      order={{
        cargoLines,
        totalPallets,
        totalSpaces: totalPallets,
        totalWeightKg,
        requiresTailLift,
      }}
    />,
  );
}

const summaryText = () => screen.getByTestId("cargo-summary");

describe("CargoSummary", () => {
  it("shows pallets, weight and tail-lift when it is required", async () => {
    await renderSummary(12, 4200, true);

    expect(summaryText()).toHaveTextContent(
      "12 pallets · 4,200 kg · Tail-lift",
    );
  });

  it("leaves tail-lift out when it is not required", async () => {
    await renderSummary(12, 4200, false);

    expect(summaryText()).toHaveTextContent(/^12 pallets · 4,200 kg$/);
  });

  it("uses the singular for one pallet", async () => {
    await renderSummary(1, 4200, false);

    expect(summaryText()).toHaveTextContent(/^1 pallet · /);
  });

  it("never says 0 pallets when the cargo has none", async () => {
    await renderSummary(0, 900, false, [
      line("CUBIC_METRE", 2.5),
      line("ITEM", 12),
    ]);

    expect(summaryText()).toHaveTextContent(/^2\.5 m³ · 12 items · 900 kg$/);
    expect(summaryText()).not.toHaveTextContent(/pallet/);
  });

  it("shows only the weight for loose kilograms", async () => {
    await renderSummary(0, 400, false, [line("KG", 400)]);

    expect(summaryText()).toHaveTextContent(/^400 kg$/);
  });

  it("shows every unit the order carries, in order", async () => {
    await renderSummary(4, 3000, false, [
      line("CUBIC_METRE", 1.5),
      line("ITEM", 1),
    ]);

    expect(summaryText()).toHaveTextContent(
      "4 pallets · 1.5 m³ · 1 item · 3,000 kg",
    );
  });

  it("separates thousands on a large weight", async () => {
    await renderSummary(3, 123456, false);

    expect(summaryText()).toHaveTextContent(/123,456 kg$/);
  });

  it("names pallets, weight and tail-lift in its accessibility label", async () => {
    await renderSummary(12, 4200, true);

    expect(
      screen.getByLabelText("Cargo: 12 pallets, 4,200 kg, tail-lift required"),
    ).toBeOnTheScreen();
  });

  it("omits tail-lift from the accessibility label when not required", async () => {
    await renderSummary(1, 900, false);

    expect(screen.getByLabelText("Cargo: 1 pallet, 900 kg")).toBeOnTheScreen();
  });
});
