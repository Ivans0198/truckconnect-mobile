import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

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

  it("shows the description under the message when given", async () => {
    await render(
      <EmptyState
        message="No documents yet"
        description="Add your licence so you can keep taking orders."
      />,
    );

    expect(screen.getByText("No documents yet")).toBeTruthy();
    expect(
      screen.getByText("Add your licence so you can keep taking orders."),
    ).toBeTruthy();
  });

  it("draws a secondary action with a border and no fill", async () => {
    await render(
      <EmptyState
        message="No orders for today yet."
        action={{ label: "Refresh", onPress: jest.fn(), variant: "secondary" }}
      />,
    );

    const style = StyleSheet.flatten(
      screen.getByRole("button", { name: "Refresh" }).props.style,
    );

    expect(style).toMatchObject({ borderWidth: 2 });
    expect(style.backgroundColor).toBeUndefined();
  });

  it("adds no padding of its own when flush", async () => {
    await render(
      <EmptyState
        flush
        testID="empty"
        action={{ label: "Refresh", onPress: jest.fn() }}
      />,
    );

    const style = StyleSheet.flatten(screen.getByTestId("empty").props.style);

    expect(style.padding).toBe(0);
  });
});
