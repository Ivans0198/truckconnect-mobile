import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import { useCurrentAccount } from "@/auth/use-current-account";

import {
  copyEvidence,
  discardIncidentFiles,
  type IncidentReport,
} from "./incident-files";
import { settleDraft } from "./draft-store";
import { enqueueIncident } from "./enqueue-incident";
import { INCIDENTS_KEY } from "./query-keys";
import { sendIncident } from "./send-incident";
import type {
  EvidenceFile,
  IncidentBody,
  QueuedEvidence,
  SubmitIncidentOutcome,
} from "./types";

export type SubmitResult = SubmitIncidentOutcome | { kind: "ignored" };

const NOT_SAVED_MESSAGE =
  "The files could not be prepared for sending. Try again. Nothing you entered was lost.";
const SIGNED_OUT_MESSAGE =
  "Your session could not be checked. Try again. Nothing you entered was lost.";

function newReportId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// La carpeta del reporte solo vive más allá del envío si el reporte se encola.
// Si no se puede borrar, el envío no falla por eso.
async function cleanUp(report: IncidentReport): Promise<void> {
  try {
    await discardIncidentFiles(report);
  } catch (error) {
    console.error("An incident folder could not be deleted", error);
  }
}

type Submitter = {
  submit: (
    body: Omit<IncidentBody, "evidence">,
    evidence: readonly EvidenceFile[],
  ) => Promise<SubmitResult>;
  isSending: boolean;
};

// Con `draftId` se reenvía un borrador que el back rechazó: el reporte conserva
// su id y su carpeta, y el borrador solo se va si el reporte se registra o
// queda en la cola. Un rechazo o un fallo lo dejan como estaba.
// Con red envía directo; sin red, o con un fallo temporal, el reporte entra en
// la cola de E2 con su evidencia en el teléfono (research R4, regla 3). Un
// rechazo no toca lo que el conductor cargó: el formulario sigue siendo suyo.
export function useSubmitIncident(draftId?: string): Submitter {
  const queryClient = useQueryClient();
  const driverId = useCurrentAccount().data?.id;
  const inFlight = useRef(false);
  const [isSending, setIsSending] = useState(false);

  const submit = useCallback<Submitter["submit"]>(
    async (body, evidence) => {
      if (inFlight.current) return { kind: "ignored" };
      if (driverId === undefined) {
        return { kind: "not-saved", message: SIGNED_OUT_MESSAGE };
      }
      inFlight.current = true;
      setIsSending(true);
      const report = { driverId, reportId: draftId ?? newReportId() };
      // La carpeta sigue en el teléfono solo si el reporte quedó en la cola.
      let isQueued = false;
      // La carpeta de un borrador se queda hasta que el reporte se registre.
      let keepsFolder = draftId !== undefined;
      try {
        const copies = await copyEvidence(report, [...evidence]);
        const queue = (files: QueuedEvidence[]): SubmitIncidentOutcome => {
          enqueueIncident(
            { orderId: body.orderId ?? null, body, files },
            { driverId, id: report.reportId },
          );
          isQueued = true;
          if (draftId !== undefined) settleDraft(draftId);
          return { kind: "queued" };
        };
        if (!onlineManager.isOnline()) return queue(copies);
        const result = await sendIncident({ body, files: copies });
        switch (result.kind) {
          case "done":
            keepsFolder = false;
            if (draftId !== undefined) settleDraft(draftId);
            await queryClient.invalidateQueries({ queryKey: INCIDENTS_KEY });
            return { kind: "sent", incidentId: result.incident.id };
          case "rejected":
            return { kind: "rejected", message: result.message };
          case "retry":
            return queue(result.files);
        }
      } catch (error) {
        console.error("The incident could not be sent", error);
        return { kind: "not-saved", message: NOT_SAVED_MESSAGE };
      } finally {
        if (!isQueued && !keepsFolder) await cleanUp(report);
        inFlight.current = false;
        setIsSending(false);
      }
    },
    [driverId, draftId, queryClient],
  );

  return { submit, isSending };
}
