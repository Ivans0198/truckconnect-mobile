# Data model: Incidentes

Tipos del lado de la app. Los del servidor salen siempre de
`src/api/schema.d.ts` (`components["schemas"][...]`); aquí solo se nombran.
Decisiones en [research.md](./research.md).

## Del contrato (no se escriben a mano)

| Nombre en la app   | Esquema                                   | Uso                                             |
| ------------------ | ----------------------------------------- | ----------------------------------------------- |
| `IncidentReason`   | `IncidentReason`                          | Los once motivos                                |
| `IncidentStatus`   | `IncidentStatus`                          | `OPEN`, `IN_REVIEW`, `SOLVED`                   |
| `Incident`         | `IncidentResponseDto`                     | Lista y detalle; varios campos `null`           |
| `IncidentEvidence` | `IncidentEvidenceDto`                     | Evidencia con `downloadUrl`                     |
| `IncidentBody`     | `CreateIncidentDto`                       | Cuerpo de `POST /incidents`                     |
| `EvidenceInput`    | `IncidentEvidenceInputDto`                | Cada archivo dentro de `evidence[]`             |
| `EvidenceMimeType` | `RequestIncidentUploadUrlDto["mimeType"]` | Los cuatro tipos aceptados                      |
| `IncidentPage`     | respuesta 200 de `GET /incidents`         | `items`, `total`, `page`, `limit`, `totalPages` |

`Incident` tiene `null` posible en `title`, `description`, `reasonOther`,
`driver`, `orderId` y `orderNumber` por la retención. Ningún componente los lee
sin pasar por las funciones de `labels.ts` (R12).

## Constantes (`src/incidents/constants.ts`)

| Nombre                                  | Valor                    | Origen                          |
| --------------------------------------- | ------------------------ | ------------------------------- |
| `INCIDENT_TITLE_MIN` / `_MAX`           | 3 / 120                  | `CreateIncidentDto.title`       |
| `INCIDENT_REASON_OTHER_MIN` / `_MAX`    | 3 / 120                  | `CreateIncidentDto.reasonOther` |
| `INCIDENT_DESCRIPTION_MIN` / `_MAX`     | 10 / 2000                | `CreateIncidentDto.description` |
| `INCIDENT_EVIDENCE_MAX_BYTES`           | 10485760                 | `RequestIncidentUploadUrlDto`   |
| `INCIDENT_EVIDENCE_MIME_TYPES`          | jpeg, png, webp, pdf     | `RequestIncidentUploadUrlDto`   |
| `INCIDENT_MAX_EVIDENCE_FILES`           | 5                        | Revisión de la spec             |
| `INCIDENTS_PAGE_LIMIT`                  | 20                       | FR-018                          |
| `INCIDENT_FILES_DIRECTORY`              | `"incidents"`            | R5                              |
| `INCIDENT_DRAFTS_FILE_NAME`             | `"incident-drafts.json"` | R6                              |
| `INCIDENT_PHOTO_QUALITY`                | 0.8                      | Como compliance                 |
| `INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT` | 15                       | Revisión de la spec (FR-028a)   |

## Configuración (`src/incidents/config.ts`, R15)

| Nombre                          | Origen                                                  | Regla                                                                                                   |
| ------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `INCIDENT_DRAFT_RETENTION_DAYS` | `process.env.EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` | `resolveDraftRetentionDays`: entero positivo tal cual; cualquier otro valor da 15 y un aviso en consola |

Es el único número del vencimiento que no vive en el código: el defecto sí,
como constante con nombre.

## Formulario

```ts
// Un archivo elegido, antes de copiarse a la carpeta del reporte.
type EvidenceFile = {
  uri: string;
  name: string;
  mimeType: EvidenceMimeType;
  sizeBytes: number;
};

type IncidentForm = {
  title: string;
  reason: IncidentReason | null;
  reasonOther: string; // se vacía al salir de OTHER (FR-006)
  description: string;
  orderId: string | null; // null = "No order"
  evidence: EvidenceFile[]; // hasta INCIDENT_MAX_EVIDENCE_FILES
};

type IncidentFormField = "title" | "reason" | "reasonOther" | "description";

type FormValidation =
  | { kind: "valid"; body: Omit<IncidentBody, "evidence"> }
  | { kind: "invalid"; errors: Partial<Record<IncidentFormField, string>> };

type EvidenceCheck =
  | { kind: "ok" }
  | { kind: "wrong-type" }
  | { kind: "too-large" }
  | { kind: "limit-reached" };
```

Reglas de `validateIncidentForm`:

- Recorta `title`, `reasonOther` y `description` antes de medir.
- `reasonOther` se valida y se incluye solo si `reason === "OTHER"`.
- `orderId` se incluye solo si no es `null`. `driverId` nunca.

## Cola (`src/offline/types.ts`)

```ts
// Variante `incident` de QueuedPayload. El id de la acción es el reportId de
// la carpeta de archivos.
type IncidentPayload = {
  kind: "incident";
  orderId: string | null; // referencia de la orden; no define el carril (R1)
  body: Omit<IncidentBody, "evidence">;
  files: QueuedEvidence[]; // en Paths.document/incidents/<driverId>/<id>/
};

type QueuedEvidence = {
  uri: string;
  name: string;
  mimeType: EvidenceMimeType;
  sizeBytes: number;
  fileKey: string | null; // se llena con patch apenas sube (R3)
};

// R1. Pura.
laneOf(action: QueuedAction): string;
// "order-status" y "pod" -> action.orderId; "incident" -> `incident:${action.id}`

// R2. QueueNotice pasa a unión discriminada.
type QueueNotice =
  | { subject: "order"; orderId: string; orderNumber: string; message: string }
  | { subject: "incident"; draftId: string; message: string };

noticeKeyOf(notice: QueueNotice): string; // "order:<orderId>" | "incident:<draftId>"
```

`patch(id, changes)` acepta `Partial<PodPayload> | Partial<IncidentPayload>`
(el sender de incidentes cambia `files` con la clave nueva).

## Envío

```ts
type IncidentSendResult =
  | { kind: "done"; incident: Incident }
  | { kind: "retry"; files: QueuedEvidence[] } // con las claves que ya hay
  | { kind: "rejected"; status: number; message: string };

// Lo que el formulario recibe al tocar "Submit report".
type SubmitIncidentOutcome =
  | { kind: "sent"; incidentId: string }
  | { kind: "queued" }
  | { kind: "rejected"; message: string } // el formulario queda abierto
  | { kind: "not-saved"; message: string }; // no se pudo copiar al disco
```

## Borrador rechazado (`src/incidents/draft-store.ts`)

```ts
type RejectedIncidentDraft = {
  id: string; // el id de la acción que se rechazó, y el de su carpeta
  driverId: string;
  form: Omit<IncidentForm, "evidence">;
  evidence: EvidenceFile[]; // las copias de la carpeta del reporte
  rejectedAt: string; // ISO
  expiresAt: string; // ISO, rejectedAt + INCIDENT_DRAFT_RETENTION_DAYS; se fija al rechazar
  message: string; // lo que dijo el back
};

// Puras (R15).
daysUntilDeletion(expiresAt: string, now: number): number; // redondeado hacia arriba, mínimo 0
deletionTextOf(days: number): string; // "Deleted in 12 days" | "Deleted in 1 day" | "Deleted today"
isExpired(draft: RejectedIncidentDraft, now: number): boolean; // now >= expiresAt
```

Transiciones:

```text
formulario --Submit, done--------------------> (nada guardado; detalle)
formulario --Submit, retry o sin red---------> acción encolada
formulario --Submit, rejected----------------> formulario con el mensaje
acción encolada --done-----------------------> (se borra la carpeta)
acción encolada --retry----------------------> acción encolada (claves guardadas)
acción encolada --rejected-------------------> borrador rechazado + aviso
borrador rechazado --abrir y Submit----------> como formulario; al salir bien
                                                o al encolar, el borrador se borra
borrador rechazado --Discard-----------------> (se borra con su carpeta)
borrador rechazado --vence (al abrir la app
                     o volver al frente)-------> (se borra con su carpeta; salvo
                                                el abierto en el formulario)
```

Un borrador reenviado que se encola reusa su carpeta: el `id` de la nueva
acción es el del borrador.

## Lo que muestra "My incidents" arriba

```ts
type LocalIncidentRow =
  | { kind: "not-sent"; draft: RejectedIncidentDraft; deletionText: string }
  | { kind: "pending"; action: Extract<QueuedAction, { kind: "incident" }> };
```

Primero los "not-sent" y después los "pending", cada grupo del más nuevo al
más viejo, solo del conductor de la sesión.
