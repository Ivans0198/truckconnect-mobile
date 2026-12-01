// Calidad de la foto del POD: lo bastante nítida para leer la mercancía y
// bajo el límite de subida del back.
export const POD_PHOTO_QUALITY = 0.6;
// Tope de `RequestPodUploadUrlDto.fileSizeBytes` (10 MiB).
export const POD_MAX_FILE_BYTES = 10_485_760;
// Hasta esta distancia al destino la ubicación cuenta como verificada.
export const POD_NEAR_RADIUS_M = 200;

// Límites de `CreatePodDto`.
export const RECEIVER_NAME_MIN = 2;
export const RECEIVER_NAME_MAX = 120;
export const RECEIVER_ROLE_MAX = 100;
export const DELIVERY_NOTES_MAX = 1000;

// Cuánto se guardan la foto y la firma de un POD que el back no aceptó con la
// orden fuera de AT_DELIVERY (FR-028).
export const POD_REJECTED_DRAFT_RETENTION_DAYS = 7;

export const POD_FILES_DIRECTORY = "pod";
export const POD_DRAFTS_FILE_NAME = "pod-drafts.json";

// El orden es fijo: el indicador marca hechos los pasos anteriores al actual.
export const POD_STEPS = ["photo", "signature", "confirm"] as const;

// El recuadro de firma: al menos tan alto como el del mockup 04.
export const SIGNATURE_PAD_HEIGHT = 180;
export const SIGNATURE_STROKE_WIDTH = 3;
