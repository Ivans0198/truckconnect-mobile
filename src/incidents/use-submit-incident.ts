import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import { useCurrentAccount } from "@/auth/use-current-account";

import {
  copyEvidence,
  discardIncidentFiles,
  type IncidentReport,
} from "./incident-files";
import { INCIDENTS_KEY } from "./query-keys";
import { sendIncident } from "./send-incident";
import type {
  EvidenceFile,
  IncidentBody,
  SubmitIncidentOutcome,
} from "./types";

export type SubmitResult = SubmitIncidentOutcome | { kind: "ignored" };

export const NOT_SENT_MESSAGE =
  "The report was not sent. Check your connection and try again. Nothing you entered was lost.";
const NOT_SAVED_MESSAGE =
  "The files could not be prepared for sending. Try again. Nothing you entered was lost.";
const SIGNED_OUT_MESSAGE =
  "Your session could not be checked. Try again. Nothing you entered was lost.";

function newReportId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// La carpeta del reporte solo existe mientras se envía; si no se puede
// borrar, el envío no falla por eso.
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

// Envía un reporte con red (research R4): copia la evidencia, sube cada
// archivo, registra el reporte y borra la copia. Un fallo temporal o un
// rechazo no tocan lo que el conductor cargó: el formulario sigue siendo suyo.
export function useSubmitIncident(): Submitter {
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
      const report = { driverId, reportId: newReportId() };
      try {
        const files = await copyEvidence(report, [...evidence]);
        const result = await sendIncident({ body, files });
        await cleanUp(report);
        switch (result.kind) {
          case "done":
            await queryClient.invalidateQueries({ queryKey: INCIDENTS_KEY });
            return { kind: "sent", incidentId: result.incident.id };
          case "rejected":
            return { kind: "rejected", message: result.message };
          case "retry":
            return { kind: "not-saved", message: NOT_SENT_MESSAGE };
        }
      } catch (error) {
        console.error("The incident could not be sent", error);
        await cleanUp(report);
        return { kind: "not-saved", message: NOT_SAVED_MESSAGE };
      } finally {
        inFlight.current = false;
        setIsSending(false);
      }
    },
    [driverId, queryClient],
  );

  return { submit, isSending };
}
