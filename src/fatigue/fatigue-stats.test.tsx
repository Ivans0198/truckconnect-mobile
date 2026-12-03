import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { fontSize } from "@/theme/tokens";

import { FatigueStats } from "./fatigue-stats";

const MINUTE_MS = 60_000;

async function renderStats(): Promise<void> {
  await render(
    <FatigueStats
      hoursRemaining={6.5}
      nextBreak={{ kind: "in", ms: 132 * MINUTE_MS }}
      weekHours={38.1667}
    />,
  );
}

describe("FatigueStats", () => {
  it("draws the three labels as captions in uppercase (mockup 12)", async () => {
    await renderStats();

    for (const label of ["Remaining", "Next break in", "This week"]) {
      const text = screen.getByText(label);
      expect(text.props.dataSet?.caption).toBe("true");
      expect(StyleSheet.flatten(text.props.style).textTransform).toBe(
        "uppercase",
      );
    }
  });

  it("never draws a label below 12 px (design-system floor)", async () => {
    await renderStats();

    for (const label of ["Remaining", "Next break in", "This week"]) {
      const { fontSize: size } = StyleSheet.flatten(
        screen.getByText(label).props.style,
      );
      expect(size).toBeGreaterThanOrEqual(12);
    }
  });

  it("draws every value at the body size or more", async () => {
    await renderStats();

    for (const value of ["6h 30m", "2h 12m", "38h / 72h"]) {
      const size = StyleSheet.flatten(
        screen.getByText(value).props.style,
      ).fontSize;
      expect(size).toBeGreaterThanOrEqual(fontSize.body);
    }
  });

  it("gives each stat one accessible name with its label and value", async () => {
    await renderStats();

    expect(screen.getByLabelText("Remaining: 6h 30m")).toBeOnTheScreen();
    expect(screen.getByLabelText("Next break in: 2h 12m")).toBeOnTheScreen();
    expect(screen.getByLabelText("This week: 38h / 72h")).toBeOnTheScreen();
  });
});
