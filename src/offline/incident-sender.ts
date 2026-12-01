import type { QueryClient } from "@tanstack/react-query";

import { INCIDENT_DRAFT_RETENTION_DAYS } from "@/incidents/config";
import { discardIncidentFiles } from "@/incidents/incident-files";
import { INCIDENTS_KEY } from "@/incidents/query-keys";
import { sendIncident } from "@/incidents/send-incident";
import type { QueuedEvidence } from "@/incidents/types";

import { useQueueStore } from "./queue-store";
import type { QueuedAction, SendResult, Sender } from "./types";

type IncidentAction = Extract<QueuedAction, { kind: "incident" }>;

function endWithPeriod(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

// El aviso de un reporte que el back no aceptó. El borrador se restaura aparte,
// con `onDropped`.
function rejectionNotice(action: IncidentAction, message: string) {
  return {
    subject: "incident",
    draftId: action.id,
    message: `Your report "${action.body.title}" was not accepted: ${endWithPeriod(message)} Open it to fix and send it again. It will be deleted in ${INCIDENT_DRAFT_RETENTION_DAYS} days if you don't send it.`,
  } as const;
}

// Las claves se guardan en la cola apenas su archivo sube: un reintento no
// vuelve a subirlo (contrato, regla 3).
function storedFiles(action: IncidentAction): QueuedEvidence[] {
  const stored = useQueueStore
    .getState()
    .actions.find((candidate) => candidate.id === action.id);
  return stored?.kind === "incident" ? stored.files : action.files;
}

function keepFiles(action: IncidentAction, files: QueuedEvidence[]): void {
  useQueueStore.getState().patch(action.id, { files });
}

// Con el reporte registrado la evidencia ya está en el back: se borra del
// teléfono.
async function finish(
  action: IncidentAction,
  queryClient: QueryClient,
): Promise<SendResult> {
  void queryClient.invalidateQueries({ queryKey: INCIDENTS_KEY });
  try {
    await discardIncidentFiles({
      driverId: action.driverId,
      reportId: action.id,
    });
  } catch (cause) {
    // Una carpeta que no se borra no cambia que el reporte ya se registró.
    console.error(
      "The incident files could not be deleted after sending",
      cause,
    );
  }
  return { kind: "done" };
}

// Sender de `kind: "incident"`. Un rechazo saca de la cola solo al incidente
// (su carril es propio) y lo deja como borrador con su aviso.
export function createIncidentSender(
  queryClient: QueryClient,
): Sender<"incident"> {
  return async (action) => {
    let result;
    try {
      result = await sendIncident(
        { body: action.body, files: storedFiles(action) },
        {
          onKey: (index, fileKey) =>
            keepFiles(
              action,
              storedFiles(action).map((file, at) =>
                at === index ? { ...file, fileKey } : file,
              ),
            ),
        },
      );
    } catch (cause) {
      // Un archivo que falta del disco no se arregla reintentando, pero el
      // reporte no se descarta: queda en la cola hasta que una persona lo vea.
      console.error(
        `The queued incident ${action.id} could not be sent`,
        cause,
      );
      return { kind: "retry" };
    }
    if (result.kind === "done") return finish(action, queryClient);
    if (result.kind === "retry") {
      keepFiles(action, result.files);
      return { kind: "retry" };
    }
    return {
      kind: "rejected",
      notice: rejectionNotice(action, result.message),
      order: null,
      message: result.message,
    };
  };
}
