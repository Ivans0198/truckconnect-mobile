import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it.each([
    ["OPEN", "Open"],
    ["IN_REVIEW", "In review"],
    ["SOLVED", "Solved"],
  ] as const)("shows %s as the text '%s'", async (status, label) => {
    await render(<StatusBadge status={status} />);

    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it("shows a neutral label for a status the contract does not declare", async () => {
    await render(<StatusBadge status={"ESCALATED" as never} />);

    expect(screen.getByText("Unknown status")).toBeOnTheScreen();
  });

  it("exposes the status to screen readers", async () => {
    await render(<StatusBadge status="IN_REVIEW" />);

    expect(screen.getByLabelText("Status: In review")).toBeOnTheScreen();
  });

  it("draws the text at 16 or larger", async () => {
    await render(<StatusBadge status="OPEN" />);

    const style = StyleSheet.flatten(screen.getByText("Open").props.style);
    expect(style.fontSize).toBeGreaterThanOrEqual(16);
  });
});
