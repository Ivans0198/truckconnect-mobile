import { render, screen } from "@testing-library/react-native";

import { HoursRing } from "./hours-ring";
import type { FatigueState } from "./types";

describe("HoursRing", () => {
  it("names the known states", async () => {
    await render(<HoursRing state="on_break" hoursWorked={5.5} />);

    expect(screen.getByText("On break")).toBeOnTheScreen();
  });

  it("shows a neutral label for a state the app does not know", async () => {
    await render(
      <HoursRing state={"parked" as FatigueState} hoursWorked={5.5} />,
    );

    expect(screen.getByText("Status unknown")).toBeOnTheScreen();
  });
});
