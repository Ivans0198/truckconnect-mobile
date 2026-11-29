import { fireEvent, screen } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { inTransitOrder } from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { PodPlaceholder } from "./pod-placeholder";

const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: jest.fn(),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
}));

describe("PodPlaceholder", () => {
  it("shows Proof of delivery, the order number and that it comes later", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(inTransitOrder)),
    );
    await renderWithQuery(<PodPlaceholder orderId={inTransitOrder.id} />);

    expect(screen.getByText("Proof of delivery")).toBeOnTheScreen();
    expect(await screen.findByText("TC-1001")).toBeOnTheScreen();
    expect(
      screen.getByText(/will be available in an upcoming version/),
    ).toBeOnTheScreen();
  });

  it("goes back from the button", async () => {
    await renderWithQuery(<PodPlaceholder orderId="missing" />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Back to the order" }),
    );

    expect(mockBack).toHaveBeenCalled();
  });
});
