import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { createElement, type ReactNode } from "react";

import { itRejectsWithApiFailure } from "@/test/failure-kinds";
import { openIncident } from "@/test/incident-fixtures";
import { queryClient as appQueryClient } from "@/api/query-client";
import { apiUrl, server } from "@/test/server";

import {
  fetchIncident,
  IncidentUnavailableError,
  useIncident,
} from "./detail-query";

// La política de reintentos de la app (con espera mínima), para comprobar que
// un 403 o un 404 no se reintentan.
function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        ...appQueryClient.getDefaultOptions().queries,
        gcTime: Infinity,
        retryDelay: 1,
      },
    },
  });
  return createElement(QueryClientProvider, { client }, children);
}

describe("useIncident", () => {
  it("returns the incident", async () => {
    server.use(
      http.get(apiUrl("/incidents/:id"), () => HttpResponse.json(openIncident)),
    );

    const { result } = await renderHook(() => useIncident("inc-open"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.title).toBe("Flat tyre on the Monash");
  });

  it.each([403, 404])(
    "fails once with an unavailable error on a %i",
    async (status) => {
      let calls = 0;
      server.use(
        http.get(apiUrl("/incidents/:id"), () => {
          calls += 1;
          return HttpResponse.json({ message: "nope" }, { status });
        }),
      );

      const { result } = await renderHook(() => useIncident("inc-open"), {
        wrapper,
      });

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBeInstanceOf(IncidentUnavailableError);
      expect(calls).toBe(1);
    },
  );

  it("throws a plain error on any other failure", async () => {
    server.use(
      http.get(apiUrl("/incidents/:id"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );

    const { result } = await renderHook(() => useIncident("inc-open"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).not.toBeInstanceOf(IncidentUnavailableError);
    expect(result.current.error?.message).toContain("500");
  });
});

describe("incident detail failure kinds", () => {
  itRejectsWithApiFailure("/incidents/:id", () => fetchIncident("inc-open"));
});
