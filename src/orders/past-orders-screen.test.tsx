import { fireEvent, screen } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { ApiFailure } from "@/api/api-failure";
import {
  cancelledOrder,
  deliveredOrder,
  orderFixture,
} from "@/test/order-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { loadErrorMessage } from "@/ui/states/messages";

import { PastOrdersScreen } from "./past-orders-screen";
import type { PastOrdersPage } from "./past-orders";
import type { Order } from "./types";

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    canGoBack: () => true,
    replace: jest.fn(),
  }),
}));

beforeEach(() => {
  mockPush.mockClear();
  mockBack.mockClear();
});

function past(id: string, overrides: Partial<Order>): Order {
  return { ...orderFixture, id, orderNumber: `TC-${id}`, ...overrides };
}

const deliveredYesterday = past("d1", {
  ...deliveredOrder,
  id: "d1",
  orderNumber: "TC-D1",
  pickupWindowStart: "2026-11-25T22:00:00.000Z", // 26 Nov, 9:00 AM
  pickupSuburb: "Laverton North",
  deliverySuburb: "Mulgrave",
  driverPayoutCents: 33600,
});
const cancelledSameDay = past("c1", {
  ...cancelledOrder,
  id: "c1",
  orderNumber: "TC-C1",
  pickupWindowStart: "2026-11-25T20:00:00.000Z", // 26 Nov, 7:00 AM
  pickupSuburb: "Truganina",
  deliverySuburb: "Box Hill",
  driverPayoutCents: 0,
});
const deliveredEarlier = past("d2", {
  ...deliveredOrder,
  id: "d2",
  orderNumber: "TC-D2",
  pickupWindowStart: "2026-11-23T22:00:00.000Z", // 24 Nov
  driverPayoutCents: 12050,
});

function pagesOf(...groups: Order[][]): PastOrdersPage[] {
  return groups.map((items, index) => ({
    items,
    total: groups.flat().length,
    page: index + 1,
    limit: 20,
    totalPages: groups.length,
  }));
}

function servePages(pages: PastOrdersPage[]): { requested: string[] } {
  const requested: string[] = [];
  server.use(
    http.get(apiUrl("/orders"), ({ request }) => {
      const page = new URL(request.url).searchParams.get("page") ?? "1";
      requested.push(page);
      return HttpResponse.json(pages[Number(page) - 1]);
    }),
  );
  return { requested };
}

describe("PastOrdersScreen", () => {
  it("groups delivered and cancelled orders by day, newest day first", async () => {
    servePages(
      pagesOf([deliveredYesterday, cancelledSameDay, deliveredEarlier]),
    );
    await renderWithQuery(<PastOrdersScreen />);

    expect(await screen.findByText("Thu, 26 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByText("Tue, 24 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByText("TC-D1")).toBeOnTheScreen();
    expect(screen.getByText("TC-C1")).toBeOnTheScreen();
    expect(screen.getByText("TC-D2")).toBeOnTheScreen();
  });

  it("shows the number, route, date, status and earnings of each row", async () => {
    servePages(pagesOf([deliveredYesterday, cancelledSameDay]));
    await renderWithQuery(<PastOrdersScreen />);

    const row = await screen.findByRole("button", { name: /TC-D1/ });
    expect(row).toHaveAccessibleName(
      "TC-D1, Delivered, 26 Nov 2026, Laverton North to Mulgrave, earnings $336.00",
    );
    expect(screen.getByText("Laverton North → Mulgrave")).toBeOnTheScreen();
    expect(screen.getByText("$336.00")).toBeOnTheScreen();
    expect(screen.getByText("Delivered")).toBeOnTheScreen();
    expect(screen.getByText("Cancelled")).toBeOnTheScreen();
  });

  it("opens the read-only detail of the tapped order", async () => {
    servePages(pagesOf([deliveredYesterday]));
    await renderWithQuery(<PastOrdersScreen />);

    await fireEvent.press(await screen.findByRole("button", { name: /TC-D1/ }));

    expect(mockPush).toHaveBeenCalledWith("/orders/d1");
  });

  it("loads the next page with Load more and hides the button on the last", async () => {
    const { requested } = servePages(
      pagesOf([deliveredYesterday], [deliveredEarlier]),
    );
    await renderWithQuery(<PastOrdersScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Load more" }),
    );

    expect(await screen.findByText("TC-D2")).toBeOnTheScreen();
    expect(requested).toEqual(["1", "2"]);
    expect(
      screen.queryByRole("button", { name: "Load more" }),
    ).not.toBeOnTheScreen();
  });

  it("shows an empty state when there are no past orders", async () => {
    servePages(pagesOf([]));
    await renderWithQuery(<PastOrdersScreen />);

    expect(await screen.findByText("No past orders")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeOnTheScreen();
  });

  it("shows a loading state while the first page loads", async () => {
    server.use(
      http.get(apiUrl("/orders"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return HttpResponse.json(pagesOf([])[0]);
      }),
    );
    await renderWithQuery(<PastOrdersScreen />);

    expect(
      await screen.findByLabelText("Loading your past orders"),
    ).toBeOnTheScreen();
  });

  it("shows an error with Try again that loads the list", async () => {
    let fail = true;
    server.use(
      http.get(apiUrl("/orders"), () =>
        fail
          ? HttpResponse.json({ message: "x" }, { status: 500 })
          : HttpResponse.json(pagesOf([deliveredYesterday])[0]),
      ),
    );
    await renderWithQuery(<PastOrdersScreen />);

    expect(
      await screen.findByText(
        loadErrorMessage("your past orders", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("TC-D1")).toBeOnTheScreen();
  });

  it("keeps the loaded orders and shows the error when the next page fails", async () => {
    server.use(
      http.get(apiUrl("/orders"), ({ request }) =>
        new URL(request.url).searchParams.get("page") === "1"
          ? HttpResponse.json(
              pagesOf([deliveredYesterday], [deliveredEarlier])[0],
            )
          : HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<PastOrdersScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Load more" }),
    );

    expect(await screen.findByTestId("load-error")).toBeOnTheScreen();
    expect(screen.getByText("TC-D1")).toBeOnTheScreen();
  });

  it("goes back from the header", async () => {
    servePages(pagesOf([]));
    await renderWithQuery(<PastOrdersScreen />);

    await fireEvent.press(await screen.findByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalled();
  });
});
