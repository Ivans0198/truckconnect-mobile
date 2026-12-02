import { fireEvent, render, screen } from "@testing-library/react-native";

import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("shows only the message without an action", async () => {
    await render(<EmptyState message="No orders today." />);

    expect(screen.getByText("No orders today.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a button with the action label that calls onPress", async () => {
    const onPress = jest.fn();
    await render(
      <EmptyState
        message="No incidents yet."
        action={{ label: "Report an incident", onPress }}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Report an incident" }),
    );

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
