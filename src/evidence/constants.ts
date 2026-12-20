import type { components } from "@/api/schema";

import type { EvidenceMimeType, EvidenceStage } from "./types";

export const EVIDENCE_MAX_BYTES = 10_485_760;
export const EVIDENCE_MIME_TYPES: readonly EvidenceMimeType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];
export const EVIDENCE_FILES_DIRECTORY = "evidence";

// Los estados en que el back deja agregar o quitar archivos de cada etapa.
export const STAGE_STATUSES: Record<
  EvidenceStage,
  readonly components["schemas"]["OrderStatus"][]
> = {
  PICKUP: ["AT_PICKUP", "LOADING"],
  DELIVERY: ["AT_DELIVERY"],
};

export const EVIDENCE_REQUIRED_MESSAGE =
  "Add a photo or document of the load to continue";
