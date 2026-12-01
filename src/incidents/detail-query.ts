import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";

import { api } from "@/api/client";
import { NotRetryableError } from "@/api/not-retryable-error";

import { incidentKey } from "./query-keys";
import type { Incident } from "./types";

// 403 y 404 dicen lo mismo al conductor: ese reporte no es suyo o no existe.
const UNAVAILABLE_STATUSES: readonly number[] = [403, 404];

export class IncidentUnavailableError extends NotRetryableError {
  constructor(status: number) {
    super(`GET /incidents/{id} failed with ${status}`);
    this.name = "IncidentUnavailableError";
  }
}

export async function fetchIncident(id: string): Promise<Incident> {
  const { data, response } = await api.GET("/incidents/{id}", {
    params: { path: { id } },
  });
  if (data) return data;
  if (UNAVAILABLE_STATUSES.includes(response.status)) {
    throw new IncidentUnavailableError(response.status);
  }
  throw new Error(`GET /incidents/{id} failed with ${response.status}`);
}

export function useIncident(id: string): UseQueryResult<Incident> {
  return useQuery({
    queryKey: incidentKey(id),
    queryFn: () => fetchIncident(id),
  });
}
