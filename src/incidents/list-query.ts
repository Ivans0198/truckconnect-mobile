import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";

import { api } from "@/api/client";

import { INCIDENTS_PAGE_LIMIT } from "./constants";
import { INCIDENTS_LIST_KEY } from "./query-keys";
import type { IncidentPage } from "./types";

const FIRST_PAGE = 1;

// Nunca lleva `driverId`: el back filtra por la cuenta del Bearer. Lanza ante
// un no-2xx para que la lista muestre su error con "Try again".
export async function fetchIncidentsPage(page: number): Promise<IncidentPage> {
  const { data, response } = await api.GET("/incidents", {
    params: { query: { page, limit: INCIDENTS_PAGE_LIMIT } },
  });
  if (!data) {
    throw new Error(`GET /incidents failed with ${response.status}`);
  }
  return data;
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
