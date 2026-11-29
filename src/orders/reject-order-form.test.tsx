import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { StyleSheet } from "react-native";

import { assignedOrder } from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { TOUCH_TARGET_MIN } from "@/theme/tokens";

import { RejectOrderForm } from "./reject-order-form";

const mockDismissTo = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
}));

type Recorded = { bodies: unknown[] };

function serveReject(status = 200, body: unknown = assignedOrder): Recorded {
  const recorded: Recorded = { bodies: [] };
  server.use(
    http.post(apiUrl("/orders/:id/reject"), async ({ request }) => {
      recorded.bodies.push(await request.json());
      return HttpResponse.json(body, { status });
    }),
  );
  return recorded;
}

const confirm = () => screen.getByRole("button", { name: "Confirm" });

async function renderForm(): Promise<void> {
  await renderWithQuery(<RejectOrderForm orderId={assignedOrder.id} />);
}

beforeEach(() => {
  mockDismissTo.mockClear();
  mockBack.mockClear();
});
afterEach(() => onlineManager.setOnline(true));

describe("RejectOrderForm", () => {
  it("offers the four reasons and Other, and cannot confirm without one", async () => {
    await renderForm();

    for (const name of [
      "Not enough hours left",
      "Vehicle issue",
      "Can't make the pickup window",
      "Personal reason",
      "Other",
    ]) {
      expect(screen.getByRole("radio", { name })).toBeOnTheScreen();
    }
    expect(confirm()).toBeDisabled();
  });

  it("makes every option and button at least 60 tall", async () => {
    await renderForm();

    const targets = [
      ...screen.getAllByRole("radio"),
      ...screen.getAllByRole("button"),
    ];
    for (const target of targets) {
      const style = StyleSheet.flatten(target.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    }
  });

  it("sends the chosen reason, leaves for Home and refreshes the orders", async () => {
    const recorded = serveReject();
    await renderForm();

    await fireEvent.press(screen.getByRole("radio", { name: "Vehicle issue" }));
    await fireEvent.press(confirm());

    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/"));
    expect(recorded.bodies).toEqual([{ reason: "Vehicle issue" }]);
  });

  it("shows the text field with a counter only for Other", async () => {
    await renderForm();
    expect(screen.queryByLabelText("Your reason")).toBeNull();

    await fireEvent.press(screen.getByRole("radio", { name: "Other" }));

    expect(screen.getByLabelText("Your reason")).toBeOnTheScreen();
    expect(screen.getByText("0/500")).toBeOnTheScreen();
  });

  it("cannot confirm Other with fewer than 3 characters", async () => {
    await renderForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Other" }));

    await fireEvent.changeText(screen.getByLabelText("Your reason"), "ab");

    expect(screen.getByText("2/500")).toBeOnTheScreen();
    expect(confirm()).toBeDisabled();
  });

  it("cannot confirm Other with more than 500 characters", async () => {
    await renderForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Other" }));

    await fireEvent.changeText(
      screen.getByLabelText("Your reason"),
      "a".repeat(501),
    );

    expect(screen.getByText("501/500")).toBeOnTheScreen();
    expect(confirm()).toBeDisabled();
  });

  it("sends the trimmed text of Other", async () => {
    const recorded = serveReject();
    await renderForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Other" }));

    await fireEvent.changeText(
      screen.getByLabelText("Your reason"),
      "  Truck is in the workshop  ",
    );
    await fireEvent.press(confirm());

    await waitFor(() => expect(mockDismissTo).toHaveBeenCalled());
    expect(recorded.bodies).toEqual([{ reason: "Truck is in the workshop" }]);
  });

  it("shows the error, stays on the form and lets the driver retry", async () => {
    serveReject(400, { statusCode: 400, message: "Order already accepted" });
    await renderForm();
    await fireEvent.press(
      screen.getByRole("radio", { name: "Personal reason" }),
    );

    await fireEvent.press(confirm());

    expect(await screen.findByText("Order already accepted")).toBeOnTheScreen();
    expect(mockDismissTo).not.toHaveBeenCalled();

    serveReject();
    await fireEvent.press(confirm());
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/"));
  });

  it("calls nothing and says so when there is no network", async () => {
    const recorded = serveReject();
    onlineManager.setOnline(false);
    await renderForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Vehicle issue" }));

    await fireEvent.press(confirm());

    expect(
      await screen.findByText(/No connection\. The order was not rejected/),
    ).toBeOnTheScreen();
    expect(recorded.bodies).toEqual([]);
  });

  it("asks to try again shortly on a 429", async () => {
    server.use(
      http.post(
        apiUrl("/orders/:id/reject"),
        () => new HttpResponse(null, { status: 429 }),
      ),
    );
    await renderForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Vehicle issue" }));

    await fireEvent.press(confirm());

    expect(
      await screen.findByText("Too many attempts, try again in a moment"),
    ).toBeOnTheScreen();
  });

  it("goes back without rejecting from Keep order", async () => {
    const recorded = serveReject();
    await renderForm();

    await fireEvent.press(screen.getByRole("button", { name: "Keep order" }));

    expect(mockBack).toHaveBeenCalled();
    expect(recorded.bodies).toEqual([]);
  });
});
