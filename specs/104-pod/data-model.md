# Data model: POD (prueba de entrega)

Tipos del lado de la app. Los del back salen de `src/api/schema.d.ts` y no se
escriben a mano: `CreatePodDto`, `RequestPodUploadUrlDto`,
`PodUploadUrlResponseDto`, `DeliveryConfirmationResponseDto` y `LocationDto`.
`Order` y `TripStatus` son los de E2 (`src/orders/types.ts`,
`src/orders/lifecycle.ts`).

## Constantes

| Nombre                              | Valor               | De dónde sale                                  |
| ----------------------------------- | ------------------- | ---------------------------------------------- |
| `POD_PHOTO_QUALITY`                 | `0.6`               | R3                                             |
| `POD_MAX_FILE_BYTES`                | `10_485_760`        | `RequestPodUploadUrlDto.fileSizeBytes.maximum` |
| `POD_NEAR_RADIUS_M`                 | `200`               | Aclaración 3, FR-015                           |
| `RECEIVER_NAME_MIN`                 | `2`                 | `CreatePodDto.signedByName.minLength`          |
| `RECEIVER_NAME_MAX`                 | `120`               | `CreatePodDto.signedByName.maxLength`          |
| `RECEIVER_ROLE_MAX`                 | `100`               | `CreatePodDto.signedByRole.maxLength`          |
| `DELIVERY_NOTES_MAX`                | `1000`              | `CreatePodDto.notes.maxLength`                 |
| `POD_FILES_DIRECTORY`               | `"pod"`             | R4                                             |
| `POD_DRAFTS_FILE_NAME`              | `"pod-drafts.json"` | R4                                             |
| `POD_REJECTED_DRAFT_RETENTION_DAYS` | `7`                 | Decisión de la revisión, FR-028                |

## PodStep

```ts
type PodStep = "photo" | "signature" | "confirm";
```

El orden es fijo (`POD_STEPS`). El indicador marca hechos los anteriores al
actual.

## CapturedFile

```ts
type CapturedFile = {
  uri: string; // en Paths.document/pod/<driverId>/<orderId>/
  mimeType: "image/jpeg" | "image/png";
  capturedAt: string; // ISO, hora del teléfono
};
```

## PodDraft (FR-009)

```ts
type PodDraft = {
  driverId: string;
  orderId: string;
  step: PodStep;
  photo: CapturedFile | null;
  signature: CapturedFile | null;
  receiverName: string;
  receiverRole: string;
  notes: string;
  // Solo si volvió de un rechazo con la orden fuera de AT_DELIVERY (FR-028).
  expiresAt: string | null;
};
```

- Uno por `driverId` + `orderId` (clave `"<driverId>:<orderId>"`).
- Se crea al tocar "Use photo" (antes no hay nada que conservar), o cuando un
  POD encolado vuelve de un rechazo (`restoreRejectedPod`).
- Avanza `step` al pasar de paso. "Retake" y "Edit signature" lo bajan sin
  borrar lo cargado.
- Se borra, con su carpeta, al descartar (X) o al registrarse el POD. Al
  encolarse se borra el borrador pero **no** la carpeta: los archivos pasan al
  POD encolado.
- **Vuelta de un rechazo** (`restoreRejectedPod(pod, driverId, order)`): el
  POD rechazado pasa a ser el borrador con `step: "confirm"`, la foto, la
  firma, el nombre, el rol y las notas; las claves de subida se descartan (se
  sube de nuevo al reintentar). Reemplaza un borrador previo de la orden, si
  lo hubiera. `expiresAt` es `null` si la orden sigue en AT_DELIVERY y
  `rechazo + POD_REJECTED_DRAFT_RETENTION_DAYS` si no, o si no se pudo saber.
- **Vencimiento**: `purgeExpiredDrafts(now)` borra los borradores con
  `expiresAt <= now` y sus carpetas. Corre al hidratarse el store y cada vez
  que la app vuelve al frente. Abrir el flujo con la orden en AT_DELIVERY
  pone `expiresAt` en `null`.
- Store: `usePodDraftStore` (Zustand + `persist` en `pod-drafts.json`).

## ReceiverValidation (FR-011, FR-012)

```ts
type SignatureFormErrors = {
  signature: "empty" | null;
  receiverName: "too-short" | "too-long" | null;
  receiverRole: "too-long" | null;
};
```

`validateSignatureForm({ hasStrokes, receiverName, receiverRole })` es pura.
El nombre se recorta antes de medir.

## LocationCheck (FR-015)

```ts
type LocationCheck =
  | { kind: "near"; meters: number } // ≤ POD_NEAR_RADIUS_M
  | { kind: "far"; km: number }
  | { kind: "unknown" }; // sin permiso o sin posición
```

`locationCheckOf(position | null, order)` es pura; `distanceMeters` usa
haversine.

## PodSummary (FR-016)

```ts
type PodSummary = {
  deliverySuburb: string;
  deliveryAddress: string;
  arrivedAt: string | null; // evento AT_DELIVERY o paso pendiente
  unloadedAt: string; // hora de la foto
  minutesOnSite: number | null; // null sin arrivedAt
  signedByName: string;
  signedByRole: string | null;
  pallets: number;
  payoutCents: number;
};
```

`podSummaryOf(order, pendingSteps, draft)` es pura.

## Cola: el `kind` "pod" (FR-025 a FR-029)

Se suma a `QueuedPayload` de `src/offline/types.ts`:

```ts
type PodPayload = {
  kind: "pod";
  orderId: string;
  files: { photo: CapturedFile; signature: CapturedFile };
  receiver: { name: string; role: string | null };
  notes: string | null;
  location: LocationDto | null;
  // Se llenan con `patch` a medida que cada archivo sube (R7).
  keys: { photo: string | null; signature: string | null };
};
```

- `QueuedAction` no cambia de forma: `id`, `driverId`, `createdAt` (hora del
  toque) y `attempts` siguen siendo comunes.
- Como mucho un `kind: "pod"` por `orderId` y `driverId`.
- `QueueNotice` no cambia: cerrar un aviso no borra archivos, porque la
  evidencia de un POD rechazado vive en su borrador.

## PodSendResult (R6)

```ts
type PodSendResult =
  | { kind: "done"; order: Order }
  | { kind: "retry"; keys: PodPayload["keys"] }
  | { kind: "rejected"; status: number };
```

`sendPod` nunca lanza por un fallo de red o del back: lo devuelve. Lanza solo
si un archivo del borrador no existe (un error de programación o de disco que
no se arregla reintentando), con un mensaje que dice cuál.

## OrderWithPending (cambia, R9)

`applyPendingChanges` de E2 suma:

```ts
pendingDelivery: { tappedAt: string } | null;
```

Con un POD de la orden en la cola: `status = "DELIVERED"`,
`hasPendingSync = true` y `pendingDelivery` con la hora del toque.

## SubmitOutcome (US3, US4)

```ts
type SubmitOutcome =
  | { kind: "delivered"; orderNumber: string }
  | { kind: "queued"; orderNumber: string }
  | { kind: "rejected"; message: string }
  | { kind: "not-saved"; message: string }; // ni siquiera se pudo encolar
```

Es lo que `useSubmitPod` deja a la pantalla del paso 3.
