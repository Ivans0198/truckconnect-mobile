import type { components } from "@/api/schema";

export type EvidenceStage = components["schemas"]["OrderEvidenceStage"];
export type Evidence = components["schemas"]["OrderEvidenceResponseDto"];
export type EvidenceMimeType =
  components["schemas"]["AddOrderEvidenceDto"]["fileMimeType"];

// Un archivo ya copiado a la carpeta del conductor.
export type EvidenceFile = {
  uri: string;
  mimeType: EvidenceMimeType;
  sizeBytes: number;
};

// Variante `evidence` de la cola offline.
export type EvidencePayload = {
  kind: "evidence";
  orderId: string;
  stage: EvidenceStage;
  file: EvidenceFile;
  fileKey: string | null; // se llena con `patch` apenas sube
  // El conductor lo quitó con la subida ya hecha: falta asegurarse de que el
  // back no lo tenga.
  isRemoved?: true;
};
