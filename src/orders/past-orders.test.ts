import { http, HttpResponse } from "msw";

import { apiUrl, server } from "@/test/server";
import {
  cancelledOrder,
  deliveredOrder,
  orderFixture,
} from "@/test/order-fixtures";

import {
  fetchPastOrdersPage,
  groupByDay,
  nextPastOrdersPage,
  PAST_ORDERS_PAGE_LIMIT,
  pastOrdersWindow,
} from "./past-orders";

// Viernes 27 de noviembre de 2026, 12:35 en Melbourne (AEDT, +11).
const NOW = new Date("2026-11-27T01:35:00.000Z");

describe("pastOrdersWindow", () => {
  it("ends the instant before today starts in Melbourne", () => {
    expect(pastOrdersWindow(NOW).to).toBe("2026-11-26T12:59:59.999Z");
  });

  it("starts at the beginning of the day 30 days back", () => {
    // 28 Oct 2026 00:00 en Melbourne = 27 Oct 13:00 UTC.
    expect(pastOrdersWindow(NOW).from).toBe("2026-10-27T13:00:00.000Z");
  });

  it("stays on Melbourne midnights across the October daylight-saving change", () => {
    const early = new Date("2026-10-10T01:00:00.000Z");
    // 10 Oct 11:00 AEDT; 30 days back is 10 Sep, in AEST (+10).
    expect(pastOrdersWindow(early).from).toBe("2026-09-09T14:00:00.000Z");
  });
});

describe("fetchPastOrdersPage", () => {
  it("asks for delivered and cancelled orders, newest first", async () => {
    let query: URLSearchParams | undefined;
    server.use(
      http.get(apiUrl("/orders"), ({ request }) => {
        query = new URL(request.url).searchParams;
        return HttpResponse.json({
          items: [],
          total: 0,
          page: 2,
          limit: PAST_ORDERS_PAGE_LIMIT,
          totalPages: 0,
        });
      }),
    );
    const window = pastOrdersWindow(NOW);
    await fetchPastOrdersPage(window, 2);
    expect(query?.get("status")).toBe("delivered,cancelled");
    expect(query?.get("sort")).toBe("-pickupWindowStart");
    expect(query?.get("page")).toBe("2");
    expect(query?.get("limit")).toBe(String(PAST_ORDERS_PAGE_LIMIT));
    expect(query?.get("from")).toBe(window.from);
    expect(query?.get("to")).toBe(window.to);
  });
});

describe("nextPastOrdersPage", () => {
  const page = { items: [], total: 0, limit: 20 };
  it("returns the next page while there are more", () => {
    expect(nextPastOrdersPage({ ...page, page: 1, totalPages: 3 })).toBe(2);
  });
  it("returns undefined on the last page", () => {
    expect(
      nextPastOrdersPage({ ...page, page: 3, totalPages: 3 }),
    ).toBeUndefined();
  });
});

describe("groupByDay", () => {
  const at = (id: string, iso: string) => ({
    ...orderFixture,
    id,
    pickupWindowStart: iso,
  });

  it("groups by Melbourne day keeping the order received", () => {
    const days = groupByDay([
      at("a", "2026-11-26T22:00:00.000Z"), // 27 Nov 9:00 AM
      at("b", "2026-11-26T20:00:00.000Z"), // 27 Nov 7:00 AM
      at("c", "2026-11-25T22:00:00.000Z"), // 26 Nov
    ]);
    expect(days.map((day) => day.date)).toEqual(["2026-11-27", "2026-11-26"]);
    expect(days[0]?.orders.map((order) => order.id)).toEqual(["a", "b"]);
  });

  it("puts a late evening pickup on its Melbourne day, not the UTC one", () => {
    const days = groupByDay([at("late", "2026-11-26T14:30:00.000Z")]); // 27 Nov 1:30 AM
    expect(days[0]?.date).toBe("2026-11-27");
  });

  it("returns no days for no orders", () => {
    expect(groupByDay([])).toEqual([]);
  });

  it("keeps delivered and cancelled orders together on the same day", () => {
    const days = groupByDay([deliveredOrder, cancelledOrder]);
    expect(days).toHaveLength(1);
    expect(days[0]?.orders).toHaveLength(2);
  });
});
