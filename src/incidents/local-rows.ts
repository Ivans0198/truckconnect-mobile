import type { QueuedAction } from "@/offline/types";

import { daysUntilDeletion, deletionTextOf } from "./draft-expiry";
import type { LocalIncidentRow, RejectedIncidentDraft } from "./types";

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

// Los borradores que el back rechazó, del conductor de la sesión: el que se
// borra antes va primero, porque es el que más urge corregir.
export function notSentRowsOf(
  drafts: Record<string, RejectedIncidentDraft>,
  driverId: string | undefined,
  now: number,
): LocalIncidentRow[] {
  if (driverId === undefined) return [];
  return Object.values(drafts)
    .filter((draft) => draft.driverId === driverId)
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
    .map((draft) => {
      const days = daysUntilDeletion(draft.expiresAt, now);
      return {
        kind: "not-sent",
        draft,
        deletionText: deletionTextOf(days),
        isUrgent: days <= 1,
      };
    });
}
