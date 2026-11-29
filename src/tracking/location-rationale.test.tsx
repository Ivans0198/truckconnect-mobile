import { render, screen, userEvent } from "@testing-library/react-native";

import { LocationRationale } from "./location-rationale";

describe("LocationRationale", () => {
  it("explains why the app needs the location during the trip", async () => {
    await render(<LocationRationale onContinue={jest.fn()} />);

    expect(
      screen.getByText(/needs your location while you drive an order/),
    ).toBeOnTheScreen();
  });

  it("calls onContinue from the Continue button", async () => {
    const onContinue = jest.fn();
    await render(<LocationRationale onContinue={onContinue} />);

    await userEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
