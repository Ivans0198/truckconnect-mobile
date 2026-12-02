import type { QueuedAction } from "@/offline/types";

import type { LocalIncidentRow } from "./types";

// Los incidentes encolados del conductor de la sesión, el más reciente
// primero. Una acción de otro tipo o de otra cuenta no es una fila.
export function pendingRowsOf(
  actions: readonly QueuedAction[],
  driverId: string | undefined,
): LocalIncidentRow[] {
  if (driverId === undefined) return [];
  return actions
    .flatMap((action) =>
      action.kind === "incident" && action.driverId === driverId
        ? [action]
        : [],
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((action) => ({ kind: "pending", action }));
}
