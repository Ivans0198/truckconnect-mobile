// Límites del contrato (CreateIncidentDto y RequestIncidentUploadUrlDto).
export const INCIDENT_TITLE_MIN = 3;
export const INCIDENT_TITLE_MAX = 120;
export const INCIDENT_REASON_OTHER_MIN = 3;
export const INCIDENT_REASON_OTHER_MAX = 120;
export const INCIDENT_DESCRIPTION_MIN = 10;
export const INCIDENT_DESCRIPTION_MAX = 2000;
export const INCIDENT_EVIDENCE_MAX_BYTES = 10_485_760;

export const INCIDENT_EVIDENCE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

// Decisión de la revisión de la spec, no del contrato.
export const INCIDENT_MAX_EVIDENCE_FILES = 5;
export const INCIDENTS_PAGE_LIMIT = 20;

export const INCIDENT_FILES_DIRECTORY = "incidents";
export const INCIDENT_DRAFTS_FILE_NAME = "incident-drafts.json";
export const INCIDENT_PHOTO_QUALITY = 0.8;
export const INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT = 15;
