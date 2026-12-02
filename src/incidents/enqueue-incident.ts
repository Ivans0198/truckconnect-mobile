import { useQueueStore } from "@/offline/queue-store";
import type { IncidentPayload, QueuedAction } from "@/offline/types";

type QueuedIncident = Extract<QueuedAction, { kind: "incident" }>;

// Encola el incidente con su evidencia en el teléfono. El id de la acción es
// el reportId de la carpeta de archivos, así que un mismo reporte no entra dos
// veces: si ya está, es el que queda.
export function enqueueIncident(
  input: Omit<IncidentPayload, "kind">,
  { driverId, id }: { driverId: string; id: string },
): QueuedIncident {
  const existing = useQueueStore
    .getState()
    .actions.find(
      (action): action is QueuedIncident =>
        action.kind === "incident" && action.id === id,
    );
  if (existing !== undefined) return existing;
  const action: QueuedIncident = {
    ...input,
    kind: "incident",
    id,
    driverId,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  useQueueStore.getState().add(action);
  return action;
}
