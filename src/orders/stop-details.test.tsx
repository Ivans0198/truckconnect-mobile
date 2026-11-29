import { render, screen, userEvent } from "@testing-library/react-native";

import { minimalOrder, orderFixture } from "@/test/order-fixtures";

import * as links from "./open-links";
import { StopDetails } from "./stop-details";

describe("StopDetails", () => {
  afterEach(() => jest.restoreAllMocks());

  it("shows the whole pickup", async () => {
    await render(<StopDetails order={orderFixture} stop="pickup" />);

    expect(screen.getByText("9:00–10:00 AM")).toBeOnTheScreen();
    expect(screen.getByText("12 Dohertys Rd")).toBeOnTheScreen();
    expect(screen.getByText("Laverton North 3026")).toBeOnTheScreen();
    expect(screen.getByText("Contact: Sam Warehouse")).toBeOnTheScreen();
    expect(screen.getByText("+61 3 9000 0001")).toBeOnTheScreen();
    expect(screen.getByText("Dock 4, ask for Sam.")).toBeOnTheScreen();
    expect(screen.getByText("Tail-lift required")).toBeOnTheScreen();
  });

  it("shows the whole delivery", async () => {
    await render(<StopDetails order={orderFixture} stop="delivery" />);

    expect(screen.getByText("12:00–2:00 PM")).toBeOnTheScreen();
    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.getByText("Melbourne 3000")).toBeOnTheScreen();
    expect(screen.getByText("Contact: Pat Receiving")).toBeOnTheScreen();
    expect(screen.getByText("Rear loading bay.")).toBeOnTheScreen();
    expect(screen.getByText("Tail-lift required")).toBeOnTheScreen();
  });

  it("leaves out every optional row that is null", async () => {
    const order = { ...minimalOrder, requiresTailLift: false };
    await render(<StopDetails order={order} stop="delivery" />);

    expect(screen.getByText("88 Swanston St")).toBeOnTheScreen();
    expect(screen.queryByText(/null/i)).toBeNull();
    expect(screen.queryByText("Tail-lift required")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/–/)).toBeNull();
  });

  it("shows the contact name without a call button when there is no phone", async () => {
    const order = { ...orderFixture, pickupContactPhone: null };
    await render(<StopDetails order={order} stop="pickup" />);

    expect(screen.getByText("Contact: Sam Warehouse")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("calls the contact from the phone button", async () => {
    const call = jest.spyOn(links, "callContact").mockResolvedValue(true);
    await render(<StopDetails order={orderFixture} stop="pickup" />);

    await userEvent.press(screen.getByRole("button", { name: /Call Sam/ }));

    expect(call).toHaveBeenCalledWith("+61390000001");
  });
});
