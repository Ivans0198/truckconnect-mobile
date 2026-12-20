import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";

import type { Evidence } from "./types";

export const evidenceKey = (orderId: string) =>
  ["orders", orderId, "evidence"] as const;

export function fetchEvidence(orderId: string): Promise<Evidence[]> {
  return unwrapResponse(
    api.GET("/orders/{id}/evidence", { params: { path: { id: orderId } } }),
  );
}

export function useEvidenceList(
  orderId: string,
  { enabled }: { enabled: boolean },
): UseQueryResult<Evidence[]> {
  return useQuery({
    queryKey: evidenceKey(orderId),
    queryFn: () => fetchEvidence(orderId),
    enabled,
  });
}
