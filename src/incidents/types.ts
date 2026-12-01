import type { components, operations } from "@/api/schema";

export type IncidentReason = components["schemas"]["IncidentReason"];
export type IncidentStatus = components["schemas"]["IncidentStatus"];
export type Incident = components["schemas"]["IncidentResponseDto"];
export type IncidentEvidence = components["schemas"]["IncidentEvidenceDto"];
export type IncidentBody = components["schemas"]["CreateIncidentDto"];
export type EvidenceInput = components["schemas"]["IncidentEvidenceInputDto"];
export type EvidenceMimeType =
  components["schemas"]["RequestIncidentUploadUrlDto"]["mimeType"];
export type IncidentPage =
  operations["IncidentsController_findAll"]["responses"][200]["content"]["application/json"];

// Un archivo elegido, antes de copiarse a la carpeta del reporte.
export type EvidenceFile = {
  uri: string;
  name: string;
  mimeType: EvidenceMimeType;
  sizeBytes: number;
};

export type IncidentForm = {
  title: string;
  reason: IncidentReason | null;
  reasonOther: string;
  description: string;
  orderId: string | null; // null = "No order"
  evidence: EvidenceFile[];
};

export type IncidentFormField =
  "title" | "reason" | "reasonOther" | "description";

export type FormValidation =
  | { kind: "valid"; body: Omit<IncidentBody, "evidence"> }
  | { kind: "invalid"; errors: Partial<Record<IncidentFormField, string>> };

export type EvidenceCheck =
  | { kind: "ok" }
  | { kind: "wrong-type" }
  | { kind: "too-large" }
  | { kind: "limit-reached" };

export type QueuedEvidence = EvidenceFile & { fileKey: string | null };

export type IncidentSendResult =
  | { kind: "done"; incident: Incident }
  | { kind: "retry"; files: QueuedEvidence[] }
  | { kind: "rejected"; status: number; message: string };

export type SubmitIncidentOutcome =
  | { kind: "sent"; incidentId: string }
  | { kind: "queued" }
  | { kind: "rejected"; message: string }
  | { kind: "not-saved"; message: string };

export type RejectedIncidentDraft = {
  id: string;
  driverId: string;
  form: Omit<IncidentForm, "evidence">;
  evidence: EvidenceFile[];
  rejectedAt: string;
  expiresAt: string;
  message: string;
};

// La variante `incident` de la cola llega con la historia de envío; aquí solo
// se nombra lo mínimo que la fila local necesita.
export type PendingIncidentAction = {
  id: string;
  kind: "incident";
  driverId: string;
  createdAt: string;
};

export type LocalIncidentRow =
  | { kind: "not-sent"; draft: RejectedIncidentDraft; deletionText: string }
  | { kind: "pending"; action: PendingIncidentAction };
