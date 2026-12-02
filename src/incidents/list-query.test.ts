import { http, HttpResponse } from "msw";

import { incident, incidentPage } from "@/test/incident-fixtures";
import { itRejectsWithApiFailure } from "@/test/failure-kinds";
import { apiUrl, server } from "@/test/server";

import { fetchIncidentsPage, nextIncidentsPage } from "./list-query";

describe("fetchIncidentsPage", () => {
  it("sends page and limit=20 and never driverId", async () => {
    const seen: URL[] = [];
    server.use(
      http.get(apiUrl("/incidents"), ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json(incidentPage([incident({ id: "a" })]));
      }),
    );

    await fetchIncidentsPage(1);
    await fetchIncidentsPage(2);

    expect(seen.map((url) => url.searchParams.get("page"))).toEqual(["1", "2"]);
    for (const url of seen) {
      expect(url.searchParams.get("limit")).toBe("20");
      expect(url.searchParams.has("driverId")).toBe(false);
    }
  });

  it("throws on a non-2xx answer", async () => {
    server.use(
      http.get(apiUrl("/incidents"), () =>
        HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );

    await expect(fetchIncidentsPage(1)).rejects.toThrow(/500/);
  });
});

describe("nextIncidentsPage", () => {
  it("asks for the next page only while page < totalPages", () => {
    expect(
      nextIncidentsPage(incidentPage([], { page: 1, totalPages: 2 })),
    ).toBe(2);
    expect(
      nextIncidentsPage(incidentPage([], { page: 2, totalPages: 2 })),
    ).toBeUndefined();
  });
});

describe("incidents list failure kinds", () => {
  itRejectsWithApiFailure("/incidents", () => fetchIncidentsPage(1));
});
