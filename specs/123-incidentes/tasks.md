---
description: "Task list for Incidentes"
---

# Tasks: Incidentes

**Input**: Design documents from `/specs/123-incidentes/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: MANDATORY (constitution, principle I). Every user story has its own "Tests for User Story N" section, listed before its implementation tasks. The tests are written first and confirmed failing. In Setup and Foundational too, a task that writes logic comes after the task that writes its failing test.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1 to US5)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: constantes, tipos y datos de prueba que usan todas las historias. No hay dependencias nuevas.

- [ ] T001 [P] Crear las constantes en `src/incidents/constants.ts` según data-model.md: `INCIDENT_TITLE_MIN = 3`, `INCIDENT_TITLE_MAX = 120`, `INCIDENT_REASON_OTHER_MIN = 3`, `INCIDENT_REASON_OTHER_MAX = 120`, `INCIDENT_DESCRIPTION_MIN = 10`, `INCIDENT_DESCRIPTION_MAX = 2000`, `INCIDENT_EVIDENCE_MAX_BYTES = 10_485_760`, `INCIDENT_EVIDENCE_MIME_TYPES` ("image/jpeg", "image/png", "image/webp", "application/pdf"), `INCIDENT_MAX_EVIDENCE_FILES = 5`, `INCIDENTS_PAGE_LIMIT = 20`, `INCIDENT_FILES_DIRECTORY = "incidents"`, `INCIDENT_DRAFTS_FILE_NAME = "incident-drafts.json"`, `INCIDENT_PHOTO_QUALITY = 0.8`, `INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT = 15`; y los tipos en `src/incidents/types.ts` (`EvidenceFile`, `IncidentForm`, `IncidentFormField`, `FormValidation`, `EvidenceCheck`, `IncidentSendResult`, `SubmitIncidentOutcome`, `RejectedIncidentDraft` (con `rejectedAt` y `expiresAt`), `LocalIncidentRow`), con los tipos del servidor tomados de `src/api/schema.d.ts`
- [ ] T002 [P] Crear las claves de consulta en `src/incidents/query-keys.ts`: `INCIDENTS_KEY = ["incidents"]`, `INCIDENTS_LIST_KEY = ["incidents", "list"]`, `incidentKey(id) = ["incidents", id]`
- [ ] T003 [P] Crear `src/test/incident-fixtures.ts`: incidente `OPEN` con orden y dos fotos, `IN_REVIEW` con `reviewedAt`, `SOLVED` con `solvedAt`, uno `OTHER` con `reasonOther`, uno con un PDF, uno redactado (`redactedAt` presente y `title`, `description`, `reasonOther`, `driver`, `orderId`, `orderNumber` en `null`, `evidence: []`) y `incidentPage(items, { page, totalPages })`; y sumar a `src/test/server.ts` los handlers felices de `GET /incidents` (página vacía), `GET /incidents/{id}`, `POST /incidents/upload-url`, el `PUT` a la URL prefirmada y `POST /incidents` (201)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: rótulos, validación, carriles y avisos de la cola, selectores compartidos, archivos, envío, sender, borradores rechazados, rutas y mocks del dev build

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 [P] Test de `src/incidents/labels.test.ts`: `INCIDENT_REASON_LABELS` tiene los once motivos en el orden del contrato con su nombre en inglés ("Vehicle breakdown", "Traffic accident", "Load damage", "Load discrepancy", "Site access denied", "Unsafe site conditions", "Equipment failure", "Theft or vandalism", "Injury or medical", "Weather or road", "Other"); `INCIDENT_STATUS_LABELS` da "Open", "In review", "Solved"; `reasonTextOf` devuelve `reasonOther` con `OTHER` y texto, y el rótulo en otro caso o con `reasonOther: null`; `titleTextOf` devuelve "Details cleared" con `title: null`; `isRedacted` depende solo de `redactedAt`
- [ ] T005 Implementar `src/incidents/labels.ts` hasta que pase T004 (R12)
- [ ] T006 [P] Test de `src/incidents/validation.test.ts`: `validateIncidentForm` recorta los textos; título "3–120", descripción "10–2000", `reasonOther` "3–120" solo con `OTHER` (vacío o solo espacios es error); motivo obligatorio; con un motivo distinto de `OTHER` el cuerpo nunca lleva `reasonOther` aunque el formulario lo tenga; con "No order" no lleva `orderId`; nunca lleva `driverId`. `validateEvidenceFile(file, count)` devuelve `wrong-type` fuera de los cuatro tipos, `too-large` por encima de 10485760 bytes y `limit-reached` con 5 archivos ya adjuntos (el sexto se rechaza) (R8)
- [ ] T007 Implementar `src/incidents/validation.ts` hasta que pase T006
- [ ] T008 [P] Test de `src/incidents/status-badge.test.tsx`: muestra "Open", "In review" o "Solved" como texto (no solo color) y lo expone a lectores de pantalla
- [ ] T009 Implementar `src/incidents/status-badge.tsx` con colores semánticos de `src/theme/tokens.ts` y texto ≥16 hasta que pase T008
- [ ] T010 [P] Test de `src/offline/lane.test.ts`: `laneOf` devuelve `orderId` para `order-status` y `pod`, y `incident:<id>` para `incident` con y sin orden. En `src/offline/drain.test.ts`: un incidente rechazado con `orderId` X no saca de la cola un cambio de estado de X; un cambio de estado de X en reintento no frena a un incidente con orden X; dos incidentes no se esperan entre sí. En `src/offline/pending.test.ts`: `applyPendingChanges` ignora un incidente encolado con la orden (sin "Pending sync", sin cambio de estado) (R1, contracts/incident-queue.md reglas 1 y 2)
- [ ] T011 Sumar `IncidentPayload` y `QueuedEvidence` a `src/offline/types.ts`, crear `src/offline/lane.ts`, cambiar `nextSendable`, la espera tras `retry` y `dropRejected` de `src/offline/drain.ts` a carriles, filtrar por `kind` en `src/offline/pending.ts` (`advance-order.ts`, `enqueue-pod.ts` y `use-submit-pod.ts` ya filtran por `kind`), y que `patch` en `src/offline/queue-store.ts` acepte `Partial<IncidentPayload>`, hasta que pase T010 sin tocar los tests existentes de E2 y E3
- [ ] T012 [P] Test de los avisos en `src/offline/queue-store.test.ts` y `src/orders/active-order-screen.test.tsx`: `QueueNotice` con `subject: "order"` y `subject: "incident"`; `noticeKeyOf` da "order:<orderId>" e "incident:<draftId>"; `addNotice` reemplaza el de la misma clave; `dismissNotice(key)` quita solo ese; la orden en curso muestra solo el aviso `order` de su orden y nunca uno `incident` (R2)
- [ ] T013 Convertir `QueueNotice` en unión discriminada en `src/offline/types.ts`, agregar `noticeKeyOf`, cambiar `addNotice`/`dismissNotice` en `src/offline/queue-store.ts`, y ajustar `src/offline/order-status-sender.ts`, `src/offline/pod-sender.ts`, `src/orders/active-order-screen.tsx` y `src/orders/queue-notice-banner.tsx` al aviso `order`, hasta que pase T012
- [ ] T014 [P] Test de `src/uploads/pick-file.test.ts`: `chooseFile(types)` pasa esos tipos al selector del sistema; `takePhoto` y `chooseFile` devuelven `PickedFile` con `sizeBytes` (del asset, o de `File(uri).size` si falta); permiso negado devuelve `permission-denied`; cancelado devuelve `cancelled`. Los tests de `src/compliance/document-form.test.tsx` siguen pasando (R7)
- [ ] T015 Mover `src/compliance/pick-file.ts` a `src/uploads/pick-file.ts` con `chooseFile(types)` y `sizeBytes`, crear `src/uploads/pick-file.web.ts` (`takePhoto` devuelve `assets/test/pod-photo.jpg`), mover `src/compliance/camera-rationale.tsx` a `src/uploads/camera-rationale.tsx` con el texto como prop, y actualizar `src/compliance/document-form.tsx` para importarlos, hasta que pase T014
- [ ] T016 [P] Test de `src/incidents/incident-files.test.ts`: `copyEvidence` copia cada archivo a `Paths.document/incidents/<driverId>/<reportId>/<n>.<ext>` y devuelve `QueuedEvidence` con `fileKey: null`; `discardIncidentFiles` borra la carpeta y no falla si no existe; un error de disco se lanza con la ruta en el mensaje (R5)
- [ ] T017 Implementar `src/incidents/incident-files.ts` (expo-file-system) y `src/incidents/incident-files.web.ts` (en memoria) hasta que pase T016
- [ ] T018 [P] Test de `src/incidents/send-incident.test.ts` con msw: por cada archivo sin `fileKey`, un `POST /incidents/upload-url` con `mimeType` y `fileSizeBytes` y un `PUT` sin `Authorization`; `onKey(index, fileKey)` antes del siguiente; los que ya tienen `fileKey` no se suben; luego `POST /incidents` con el cuerpo y `evidence[]` (`fileKey`, `fileMimeType`, `fileSizeBytes`) y sin `driverId`; 201 da `done` con el incidente; sin red, 5xx, 429 y 401 dan `retry` con las claves ya obtenidas; 400, 403 y 404 (al pedir URL o al registrar) dan `rejected` con el estado y el `message` de `ApiErrorDto` (lista unida con ". "); una URL vencida se pide de nuevo; un archivo que falta del disco lanza con su ruta (R3)
- [ ] T019 Implementar `src/incidents/send-incident.ts` con `uploadWithPresignedUrl` y `classifyResult` hasta que pase T018
- [ ] T020 [P] Test de `src/incidents/config.test.ts`: `resolveDraftRetentionDays` devuelve 30 con "30" y 15 con `undefined`, "", "0", "-3", "2.5" y "abc", y en esos casos registra un `console.warn` con el valor recibido; `INCIDENT_DRAFT_RETENTION_DAYS` lee `process.env.EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` (R15)
- [ ] T021 Implementar `src/incidents/config.ts` hasta que pase T020, con acceso literal a `process.env.EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` para que Expo lo incruste al construir
- [ ] T022 [P] Test de `src/incidents/draft-expiry.test.ts`: `daysUntilDeletion` redondea hacia arriba los días hasta `expiresAt` (11 días y 1 hora dan 12) y nunca da menos de 0; `deletionTextOf` da "Deleted in 12 days", "Deleted in 1 day" y, con 0, "Deleted today"; `isExpired` es verdadero desde `expiresAt` inclusive (R15)
- [ ] T023 Implementar `src/incidents/draft-expiry.ts` hasta que pase T022
- [ ] T024 [P] Test de `src/incidents/draft-store.test.ts`: `restoreRejectedIncident(action, message)` crea un `RejectedIncidentDraft` con el `id` de la acción, los campos, la evidencia con las rutas de la carpeta y el mensaje, sin claves, con `expiresAt` = hora del rechazo + `INCIDENT_DRAFT_RETENTION_DAYS` días (con el plazo reemplazado en el test por 15 y por 30); `removeDraft(id)` lo quita sin tocar archivos; `discardDraft(id)` lo quita y borra su carpeta; los cambios no mutan el estado anterior; persiste en `incident-drafts.json`, se rehidrata con el mismo `expiresAt` y sobrevive al logout; `purgeExpiredIncidentDrafts(now, { keep })` borra los vencidos con su carpeta, deja los vigentes y deja el de `keep` (el abierto en el formulario) aunque haya vencido, y quita el aviso `incident` de un borrador que borra; `setOpenDraft(id | null)` dice cuál está abierto (R6, R15)
- [ ] T025 Implementar `useIncidentDraftStore`, `restoreRejectedIncident`, `purgeExpiredIncidentDrafts` y `setOpenDraft` en `src/incidents/draft-store.ts` (Zustand + `persist` con `createFileStorage(INCIDENT_DRAFTS_FILE_NAME)`) hasta que pase T024, y esperar su hidratación junto a la de la cola en `app/_layout.tsx`
- [ ] T026 [P] Test de `src/incidents/use-incident-draft-purge.test.tsx`: corre `purgeExpiredIncidentDrafts` al montar, después de que hidrata el store, y cada vez que `AppState` pasa a `active`, con el borrador abierto como `keep`; no corre al pasar a `background`
- [ ] T027 Implementar `src/incidents/use-incident-draft-purge.ts` y montarlo en `app/(tabs)/_layout.tsx` junto a `usePurgeExpiredDrafts` hasta que pase T026
- [ ] T028 [P] Test de `src/offline/incident-sender.test.ts` y `src/offline/use-queue-drain.test.tsx`: `done` saca el incidente de la cola, borra su carpeta e invalida `["incidents"]`; `retry` guarda las claves con `patch` y lo deja; `rejected` devuelve un aviso `incident` ("Your report \"<título>\" was not accepted: <mensaje>. Open it to fix and send it again. It will be deleted in <N> days if you don't send it.", con N del plazo configurado) y `onDropped` llama `restoreRejectedIncident`, sin borrar la carpeta; un incidente rechazado con orden no saca nada más de la cola (contracts/incident-queue.md regla 4)
- [ ] T029 Implementar `createIncidentSender` en `src/offline/incident-sender.ts` y registrarlo en `src/offline/use-queue-drain.ts` junto con la restauración en `onDropped`, hasta que pase T028
- [ ] T030 [P] Test de `src/mocks/dev-incidents-handlers.test.ts`: `GET /incidents` con `page` y `limit` devuelve una página con un reporte normal y uno redactado; sin `page` o `limit` responde 400; `GET /incidents/{id}`; `upload-url` devuelve una URL del mismo mock; el `PUT` responde 200; `POST /incidents` agrega el reporte en `OPEN` y la lista lo muestra primero; un título que empieza con "Reject test" responde 400 con un `message`, para probar un rechazo en el emulador. Y que la comprobación existente de que los mocks no llegan a producción cubre el archivo nuevo (R14)
- [ ] T031 Implementar `src/mocks/dev-incidents-handlers.ts` y registrarlo donde arrancan los demás mocks del dev build hasta que pase T030
- [ ] T032 Registrar `incidents/new`, `incidents/index` e `incidents/[id]` en el `Stack` de `app/_layout.tsx` y crear `app/incidents/new.tsx`, `app/incidents/index.tsx` y `app/incidents/[id].tsx` con pantallas mínimas (`ReportIncidentScreen`, `MyIncidentsScreen`, `IncidentDetailScreen` en `src/incidents/`, cada una con su título "Report incident", "My incidents" e "Incident") (contracts/routes.md)

**Checkpoint**: la cola tiene carriles y acepta incidentes con su sender; los rechazos se guardan como borrador; las rutas existen; cada historia puede empezar

---

## Phase 3: User Story 1 - Reportar un incidente con red (Priority: P1) 🎯 MVP

**Goal**: el formulario de una pantalla con motivo, "Other reason", orden y evidencia, el envío con red y los accesos desde Home y la orden en curso

**Independent Test**: con un back simulado, el conductor completa el formulario con una foto y lo envía; la app pide una URL, sube la foto sin credenciales, registra el reporte con la clave, el tipo y el tamaño, y muestra la confirmación y el detalle

### Tests for User Story 1 (MANDATORY, write first) ⚠️

- [ ] T033 [P] [US1] Test del formulario en `src/incidents/report-incident-screen.test.tsx`: campos "Title" (placeholder "e.g. Gate locked at Braeside, nobody answering"), "Reason", "Description", "Order", "Evidence" y "Submit report"; "Order" preelige la orden de `?orderId=`, si no la orden en curso, si no "No order"; la lista de "Order" tiene solo las órdenes de hoy del conductor y "No order", y si no carga ofrece solo "No order"; "Reason" lista los once motivos; "Other" muestra "Other reason" y al cambiar a otro motivo el campo desaparece y se vacía; errores por campo con los límites "3–120", "10–2000" y "3–120" y contadores; con algo escrito, cerrar pregunta "Discard this report?" y "Keep editing" vuelve
- [ ] T034 [P] [US1] Test de `src/incidents/evidence-section.test.tsx`: "Take photo" muestra `CameraRationale` antes del permiso; con permiso negado explica y ofrece abrir los ajustes, y "Choose file" sigue disponible; una foto o un PDF elegidos aparecen como miniatura o ícono con su nombre; un tipo fuera de JPEG, PNG, WebP o PDF y un archivo de más de 10 MB no se agregan y dicen por qué; muestra "3 of 5"; con 5 archivos los dos botones están deshabilitados y dicen "Maximum 5 files"; la X ("Remove <nombre>") quita el archivo
- [ ] T035 [P] [US1] Test del envío en `src/incidents/use-submit-incident.test.tsx` con msw: un toque válido hace un `upload-url` y un `PUT` por archivo y un `POST /incidents` con el cuerpo esperado; el botón muestra que envía y un segundo toque no hace nada; con 201 se ve "Report sent. The office has been notified" y la ruta pasa a `/incidents/<id>` con `router.replace`; una URL vencida se pide de nuevo sin error; 400, 403 y 404 muestran el mensaje del back y el formulario conserva todo; sin red, 5xx y 429 no descartan nada de lo cargado
- [ ] T036 [P] [US1] Test de los accesos en `src/orders/home-screen.test.tsx` y `src/orders/active-order-screen.test.tsx`: Home muestra "Report incident" con y sin orden en curso y abre `/incidents/new`; la orden en curso muestra "Report incident" y abre `/incidents/new?orderId=<id>`
- [ ] T037 [P] [US1] Playwright en `tests/incident-report.spec.ts` con `page.route` y una captura por estado en cada viewport: formulario vacío, con errores, con "Other", con evidencia (foto web fija y un PDF) y con el tope de 5; el botón de Home y el de la orden en curso; axe sin violaciones

### Implementation for User Story 1

- [ ] T038 [US1] Implementar `src/incidents/use-incident-form.ts` (estado del formulario; `setReason` vacía `reasonOther` al salir de `OTHER`) y `src/incidents/reason-picker.tsx` y `src/incidents/order-picker.tsx` con el patrón de `TypePicker`, opciones ≥60
- [ ] T039 [US1] Implementar `src/incidents/evidence-section.tsx` con `takePhoto`, `chooseFile(INCIDENT_EVIDENCE_MIME_TYPES)`, `CameraRationale` y `validateEvidenceFile` hasta que pase T034
- [ ] T040 [US1] Implementar `src/incidents/use-submit-incident.ts` (copia con `copyEvidence`, `sendIncident`, borra la carpeta con `done` o `rejected`, invalida `["incidents"]`) hasta que pase T035
- [ ] T041 [US1] Completar `src/incidents/report-incident-screen.tsx` y `app/incidents/new.tsx` con los parámetros `orderId`, el `ConfirmDialog` de descarte y el envío, hasta que pase T033
- [ ] T042 [US1] Agregar "Report incident" en `src/orders/home-screen.tsx` (debajo de `ComplianceBanner`) y en `src/orders/active-order-screen.tsx` hasta que pase T036
- [ ] T043 [US1] Flujo de Maestro `.maestro/incident-report.yaml`: Home → "Report incident" → motivo, título, descripción → "Take photo" con la explicación y el permiso → "Submit report" → "Report sent"; la primera aserción es sobre un texto que solo tiene el formulario

**Checkpoint**: con red, el conductor reporta desde Home o desde la orden en curso

---

## Phase 4: User Story 2 - Ver mis reportes (Priority: P2)

**Goal**: "My incidents" desde el perfil, paginada, con estados de carga, vacío y error, y tolerante a reportes redactados

**Independent Test**: con un back simulado con 25 reportes, la lista muestra 20 con título, motivo, fecha en Melbourne y estado, y al llegar al final carga los 5 restantes

### Tests for User Story 2 (MANDATORY, write first) ⚠️

- [ ] T044 [P] [US2] Test de `src/incidents/list-query.test.ts` con msw: cada pedido lleva `page` y `limit=20` y nunca `driverId`; la página siguiente se pide solo si `page < totalPages`; un error no 2xx lanza
- [ ] T045 [P] [US2] Test de `src/incidents/my-incidents-screen.test.tsx`: filas con título, motivo (o "Other reason"), fecha en `Australia/Melbourne` y estado, en el orden del back; al llegar al final pide la página 2 y la agrega; vacío con explicación y "Report incident" que abre `/incidents/new`; error con "Try again"; un redactado dice "Details cleared" sin romper; tocar una fila abre `/incidents/<id>`; tirar hacia abajo recarga
- [ ] T046 [P] [US2] Test de la fila "My incidents" en `src/profile/profile-screen.test.tsx`: existe y abre `/incidents`
- [ ] T047 [P] [US2] Playwright en `tests/my-incidents.spec.ts` con `page.route` y una captura por estado en cada viewport: lista con reportes (incluido uno redactado y uno "Other"), vacía y con error; la fila del perfil; axe sin violaciones

### Implementation for User Story 2

- [ ] T048 [US2] Implementar `useMyIncidents` en `src/incidents/list-query.ts` con `useInfiniteQuery` hasta que pase T044
- [ ] T049 [US2] Implementar `src/incidents/incident-row.tsx` (con `StatusBadge`, `reasonTextOf` y `titleTextOf`) y completar `src/incidents/my-incidents-screen.tsx` con `FlatList`, `onEndReached` y `RefreshControl`, hasta que pase T045
- [ ] T050 [US2] Agregar la fila "My incidents" en `src/profile/profile-screen.tsx` hasta que pase T046

**Checkpoint**: el conductor ve sus reportes y su estado

---

## Phase 5: User Story 3 - Ver un reporte (Priority: P2)

**Goal**: el detalle de solo lectura, con evidencia, fechas de revisión y cierre, y el aviso de retención

**Independent Test**: con un back simulado, el detalle de un reporte en "In review" muestra los datos, la evidencia con miniaturas que se abren y la fecha de revisión; uno redactado muestra el aviso de retención

### Tests for User Story 3 (MANDATORY, write first) ⚠️

- [ ] T051 [P] [US3] Test de `src/incidents/detail-query.test.ts` con msw: `GET /incidents/{id}`; 403 y 404 lanzan un error "no disponible" que no se reintenta; otro error lanza
- [ ] T052 [P] [US3] Test de `src/incidents/incident-detail-screen.test.tsx`: estado, título, motivo (o "Other reason"), descripción, número de orden si existe (sin fila si no), creación y, si existen, "Reviewed" y "Solved", en hora de Melbourne; una foto se abre en grande; una foto que falla al cargar vuelve a pedir el reporte una vez; un PDF se abre con `Linking.openURL`; un redactado muestra "This report's details were cleared under the retention policy" con motivo, estado y fechas; 403/404 muestran "This report isn't available" y "Back to my incidents"; error con "Try again"; no hay ninguna acción de editar, borrar ni cerrar
- [ ] T053 [P] [US3] Playwright en `tests/incident-detail.spec.ts` con `page.route` y una captura por estado en cada viewport: detalle con fotos, con PDF, redactado, no encontrado y con error; la foto en grande; axe sin violaciones

### Implementation for User Story 3

- [ ] T054 [US3] Implementar `useIncident` en `src/incidents/detail-query.ts` hasta que pase T051
- [ ] T055 [US3] Implementar `src/incidents/evidence-viewer.tsx` (miniaturas, `Modal` a pantalla completa, PDF con `expo-linking`, `refetch` ante un error de carga)
- [ ] T056 [US3] Completar `src/incidents/incident-detail-screen.tsx` y `app/incidents/[id].tsx` hasta que pase T052

**Checkpoint**: el conductor ve cada reporte tal como lo hizo y dónde está

---

## Phase 6: User Story 4 - Reportar sin red: el reporte queda pendiente y se envía solo (Priority: P2)

**Goal**: sin red o con un fallo temporal, el reporte entra en la cola con su evidencia, se ve "Pending sync" y se manda solo

**Independent Test**: sin red simulada, "Submit report" encola el reporte, "My incidents" lo muestra arriba con "Pending sync", y al volver la red la cola sube la evidencia, lo registra y la marca desaparece

### Tests for User Story 4 (MANDATORY, write first) ⚠️

- [ ] T057 [P] [US4] Test de `src/incidents/enqueue-incident.test.ts`: crea una acción `kind: "incident"` con el `id` dado (el `reportId` de la carpeta), el `driverId`, la hora del toque, el cuerpo y la evidencia con sus claves
- [ ] T058 [P] [US4] Sumar a `src/incidents/use-submit-incident.test.tsx`: sin red desde el principio, encola y muestra "Saved. It will send when you're back online" y vuelve atrás; con red, 5xx, 429 y fallo de red encolan con las claves ya obtenidas; si un archivo no se puede copiar, muestra el error, no encola nada y el formulario conserva todo
- [ ] T059 [P] [US4] Test de punta a punta de la cola en `src/incidents/incident-offline.test.tsx`: un incidente encolado se manda al volver la red, sube solo los archivos sin clave, registra, borra la carpeta e invalida la lista; sigue en la cola después de rehidratar el store y después de logout y nuevo login de la misma cuenta
- [ ] T060 [P] [US4] Sumar a `src/incidents/my-incidents-screen.test.tsx`: un incidente encolado aparece arriba con título, motivo, hora del toque y "Pending sync" (en una región viva) y no navega; al registrarse la fila desaparece y aparece la del back
- [ ] T061 [P] [US4] Sumar a `tests/incident-report.spec.ts` el estado "Saved. It will send when you're back online" y a `tests/my-incidents.spec.ts` la lista con una fila "Pending sync", una captura en cada viewport

### Implementation for User Story 4

- [ ] T062 [US4] Implementar `enqueueIncident` en `src/incidents/enqueue-incident.ts` hasta que pase T057
- [ ] T063 [US4] Agregar la rama de cola a `src/incidents/use-submit-incident.ts` y el mensaje en `src/incidents/report-incident-screen.tsx` hasta que pasen T058 y T059
- [ ] T064 [US4] Implementar las filas "Pending sync" en `src/incidents/local-rows.ts` y mostrarlas arriba en `src/incidents/my-incidents-screen.tsx` hasta que pase T060
- [ ] T065 [US4] Flujo de Maestro `.maestro/incident-offline.yaml`: modo avión → reportar → "Saved..." → "My incidents" con "Pending sync" → quitar el modo avión → la fila pasa a "Open"

**Checkpoint**: ningún reporte se pierde por falta de señal

---

## Phase 7: User Story 5 - Corregir un reporte que el back rechazó (Priority: P3)

**Goal**: el aviso de un rechazo en Home y en la lista, la fila "Not sent" y el formulario abierto con el borrador

**Independent Test**: con un reporte en la cola y un back simulado que responde 403, la cola lo saca, Home y "My incidents" muestran el aviso, la lista lo muestra con "Not sent", y al tocarlo el formulario abre con todo cargado

### Tests for User Story 5 (MANDATORY, write first) ⚠️

- [ ] T066 [P] [US5] Test de `src/incidents/incident-notice.test.tsx`: muestra el mensaje del aviso `incident` (con los días que faltan) en una región viva; "Open report" abre `/incidents/new?draft=<id>`; cerrar quita el aviso y deja el borrador y su carpeta. Y en `src/orders/home-screen.test.tsx`: Home muestra el aviso `incident` sobre "Report incident" y nunca un aviso `order`
- [ ] T067 [P] [US5] Sumar a `src/incidents/my-incidents-screen.test.tsx`: el aviso arriba; un borrador rechazado aparece primero con "Not sent" y "Deleted in N days" (hora fija: "Deleted in 12 days", "Deleted in 1 day" y "Deleted today" según `expiresAt`) y al tocarlo abre `/incidents/new?draft=<id>`
- [ ] T068 [P] [US5] Sumar a `src/incidents/report-incident-screen.test.tsx`: con `?draft=<id>` el formulario abre con los campos, la evidencia y el mensaje del rechazo; enviarlo con éxito o encolarlo quita el borrador (al encolar, la acción reusa su `id` y su carpeta); "Discard this report?" lo borra con su carpeta; un `draft` que no existe (ya enviado, descartado o vencido) abre el formulario vacío; mientras el borrador está abierto, `setOpenDraft` lo marca y la limpieza no lo borra aunque venza; al cerrar el formulario se desmarca
- [ ] T069 [P] [US5] Test de punta a punta en `src/incidents/incident-rejected.test.tsx`: la cola manda un incidente con orden X, el back responde 403; el incidente sale, aparece el aviso y el borrador; un cambio de estado de X que estaba en la cola sigue ahí; el borrador sobrevive a rehidratar y a logout; con la hora adelantada más allá de `expiresAt` y la app vuelta al frente, el borrador, su carpeta y su fila desaparecen solos
- [ ] T070 [P] [US5] Sumar a `tests/my-incidents.spec.ts` la lista con el aviso y una fila "Not sent" con "Deleted in N days" (hora fija), y a `tests/incident-report.spec.ts` el formulario abierto desde un borrador rechazado, una captura en cada viewport

### Implementation for User Story 5

- [ ] T071 [US5] Implementar `src/incidents/incident-notice.tsx` y mostrar los avisos `incident` en `src/orders/home-screen.tsx` hasta que pase T066
- [ ] T072 [US5] Sumar las filas "Not sent" con `deletionTextOf(daysUntilDeletion(expiresAt, now))` a `src/incidents/local-rows.ts` y el aviso y esas filas a `src/incidents/my-incidents-screen.tsx` hasta que pase T067
- [ ] T073 [US5] Abrir (con `setOpenDraft`), reenviar y descartar un borrador en `src/incidents/report-incident-screen.tsx`, `src/incidents/use-incident-form.ts` y `src/incidents/use-submit-incident.ts` hasta que pasen T068 y T069

**Checkpoint**: un rechazo nunca borra lo que el conductor cargó

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: lo que solo tiene sentido con todas las historias

- [ ] T074 Recorrer quickstart.md: los checks automáticos y la lista de lo que cada historia prueba; anotar en el PR lo que una persona debe correr en el emulador (`pnpm e2e:android`)
- [ ] T075 Agregar a `docs/plan-maestro.md` la nota de traspaso de E6 a E7 (carriles de la cola, avisos `order` e `incident`, selectores en `src/uploads/`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup; bloquea todas las historias.
- **US1, US2 y US3**: dependen solo de Foundational y pueden ir en paralelo. No tocan los mismos archivos: US1 cambia `home-screen.tsx`, `active-order-screen.tsx` y el formulario; US2, `profile-screen.tsx` y la lista; US3, el detalle.
- **US4**: depende de US1 (el envío del formulario) y de US2 (la lista donde se ven las filas "Pending sync").
- **US5**: depende de US4 (solo un reporte encolado puede volver rechazado). Cambia otra vez `home-screen.tsx`, `my-incidents-screen.tsx` y el formulario, siempre después de las historias que los crearon.
- **Polish**: después de todas las historias.

### Within Each User Story

- Los tests se escriben primero y fallan antes de implementar.
- La lógica antes que la pantalla; la pantalla antes que los accesos y Maestro.
- Commit cuando una pieza queda verde.

### Parallel Opportunities

- T001, T002 y T003 en paralelo.
- En Foundational, los tests marcados [P] (T004, T006, T008, T010, T012, T014, T016, T018, T020, T022, T024, T026, T028, T030) en paralelo; cada implementación espera su test. T013 espera a T011 (los dos cambian `src/offline/types.ts`), T025 espera a T021 y T023 (usa el plazo y `isExpired`), T027 espera a T025, y T029 espera a T013 y T025.
- US1, US2 y US3 en paralelo después de Foundational.

---

## Parallel Example: User Story 1

```bash
# Los tests de US1 juntos:
Task: "Test del formulario en src/incidents/report-incident-screen.test.tsx"
Task: "Test de src/incidents/evidence-section.test.tsx"
Task: "Test del envío en src/incidents/use-submit-incident.test.tsx"
Task: "Test de los accesos en src/orders/home-screen.test.tsx y src/orders/active-order-screen.test.tsx"
Task: "Playwright en tests/incident-report.spec.ts"
```

---

## Implementation Strategy

### MVP First

1. Setup y Foundational.
2. US1: el conductor reporta con red desde Home y la orden en curso.
3. Validar US1 sola y mergear.

### Incremental Delivery

1. Foundational: la cola ya sabe mandar incidentes y guardar rechazos, aunque nada los encole todavía.
2. US1 → reportar con red.
3. US2 y US3 → ver lo reportado.
4. US4 → reportar sin red.
5. US5 → corregir un rechazo.

---

## Notes

- [P] = archivos distintos, sin dependencias pendientes.
- Las historias que tocan algo nativo (US1 cámara y permiso, US4 cola y modo avión) suman su flujo en `.maestro/` y el PR dice que una persona corre `pnpm e2e:android`, salvo que el job `android` del CI lo haya corrido.
- Ninguna captura de un estado cargado muestra un indicador de carga ni la hora real: datos simulados y hora fija.
