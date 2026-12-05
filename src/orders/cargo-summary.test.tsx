import { render, screen } from "@testing-library/react-native";

import { CargoSummary } from "./cargo-summary";

async function renderSummary(
  totalPallets: number,
  totalWeightKg: number,
  requiresTailLift: boolean,
): Promise<void> {
  await render(
    <CargoSummary order={{ totalPallets, totalWeightKg, requiresTailLift }} />,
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

  it("handles zero pallets and zero kilograms", async () => {
    await renderSummary(0, 0, false);

    expect(summaryText()).toHaveTextContent("0 pallets · 0 kg");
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
