import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";

import { unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";

import { INCIDENTS_PAGE_LIMIT } from "./constants";
import { INCIDENTS_LIST_KEY } from "./query-keys";
import type { IncidentPage } from "./types";

const FIRST_PAGE = 1;

// Nunca lleva `driverId`: el back filtra por la cuenta del Bearer. Lanza un
// ApiFailure para que la lista muestre su error con "Try again".
export async function fetchIncidentsPage(page: number): Promise<IncidentPage> {
  return unwrapResponse(
    api.GET("/incidents", {
      params: { query: { page, limit: INCIDENTS_PAGE_LIMIT } },
    }),
  );
}

export function nextIncidentsPage(lastPage: IncidentPage): number | undefined {
  return lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined;
}

export function useMyIncidents(): UseInfiniteQueryResult<
  InfiniteData<IncidentPage, number>
> {
  return useInfiniteQuery({
    queryKey: INCIDENTS_LIST_KEY,
    queryFn: ({ pageParam }) => fetchIncidentsPage(pageParam),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: nextIncidentsPage,
  });
}
