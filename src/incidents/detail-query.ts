import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";

import { ApiFailure, unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";

import { incidentKey } from "./query-keys";
import type { Incident } from "./types";

// 403 y 404 dicen lo mismo al conductor: ese reporte no es suyo o no existe.
const UNAVAILABLE_STATUSES: readonly number[] = [403, 404];

export class IncidentUnavailableError extends ApiFailure {
  constructor(failure: ApiFailure) {
    super(failure.kind, failure.status);
    this.name = "IncidentUnavailableError";
  }
}

export async function fetchIncident(id: string): Promise<Incident> {
  try {
    return await unwrapResponse(
      api.GET("/incidents/{id}", { params: { path: { id } } }),
    );
  } catch (error) {
    if (
      error instanceof ApiFailure &&
      error.status !== undefined &&
      UNAVAILABLE_STATUSES.includes(error.status)
    ) {
      throw new IncidentUnavailableError(error);
    }
    throw error;
  }
}

export function useIncident(id: string): UseQueryResult<Incident> {
  return useQuery({
    queryKey: incidentKey(id),
    queryFn: () => fetchIncident(id),
  });
}
