import { useState } from "react";

import type {
  EvidenceFile,
  IncidentForm,
  IncidentReason,
  RejectedIncidentDraft,
} from "./types";

export type IncidentFormState = {
  form: IncidentForm;
  // Hay algo escrito, elegido o adjunto que se perdería al cerrar. La orden
  // preelegida no cuenta: el conductor no la escribió.
  isDirty: boolean;
  setTitle: (title: string) => void;
  setReason: (reason: IncidentReason) => void;
  setReasonOther: (reasonOther: string) => void;
  setDescription: (description: string) => void;
  setOrderId: (orderId: string | null) => void;
  addEvidence: (file: EvidenceFile) => void;
  removeEvidence: (index: number) => void;
};

type Fields = Omit<IncidentForm, "orderId">;

const EMPTY_FIELDS: Fields = {
  title: "",
  reason: null,
  reasonOther: "",
  description: "",
  evidence: [],
};

function fieldsOf(draft: RejectedIncidentDraft | null): Fields {
  if (draft === null) return EMPTY_FIELDS;
  const { orderId: _orderId, ...form } = draft.form;
  return { ...form, evidence: draft.evidence };
}

// Estado del formulario de un reporte. `defaultOrderId` es la orden que vale
// mientras el conductor no elige otra: llega cuando carga la orden en curso.
// Con un borrador rechazado el formulario abre con todo lo que tenía, también
// su orden (o "No order"); `draft` solo se lee al montar.
export function useIncidentForm(
  defaultOrderId: string | null,
  draft: RejectedIncidentDraft | null = null,
): IncidentFormState {
  const [fields, setFields] = useState<Fields>(() => fieldsOf(draft));
  // undefined = el conductor no ha elegido; null = eligió "No order".
  const [chosenOrderId, setChosenOrderId] = useState<string | null | undefined>(
    () => draft?.form.orderId,
  );

  const update = (changes: Partial<Fields>): void =>
    setFields((current) => ({ ...current, ...changes }));

  return {
    form: { ...fields, orderId: chosenOrderId ?? defaultOrderId },
    isDirty:
      fields.title !== "" ||
      fields.reason !== null ||
      fields.reasonOther !== "" ||
      fields.description !== "" ||
      fields.evidence.length > 0,
    setTitle: (title) => update({ title }),
    // Salir de "Other" borra su texto: nunca viaja un `reasonOther` huérfano.
    setReason: (reason) =>
      setFields((current) => ({
        ...current,
        reason,
        reasonOther: reason === "OTHER" ? current.reasonOther : "",
      })),
    setReasonOther: (reasonOther) => update({ reasonOther }),
    setDescription: (description) => update({ description }),
    setOrderId: setChosenOrderId,
    addEvidence: (file) =>
      setFields((current) => ({
        ...current,
        evidence: [...current.evidence, file],
      })),
    removeEvidence: (index) =>
      setFields((current) => ({
        ...current,
        evidence: current.evidence.filter((_, i) => i !== index),
      })),
  };
}
