---
description: "Task list for POD (prueba de entrega)"
---

# Tasks: POD (prueba de entrega)

**Input**: Design documents from `/specs/104-pod/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: MANDATORY (constitution, principle I). Every user story has its own "Tests for User Story N" section, listed before its implementation tasks. The tests are written first and confirmed failing. In Setup and Foundational too, a task that writes logic comes after the task that writes its failing test.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1 to US4)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: la dependencia nativa, su configuración y los tipos compartidos

- [ ] T001 Instalar `expo-camera` con `pnpm exec expo install expo-camera` (research R1); `package.json` y `pnpm-lock.yaml`
- [ ] T002 Agregar el config plugin de `expo-camera` en `app.json` con `cameraPermission` "TruckConnect uses the camera to photograph deliveries and your compliance documents." y `recordAudioAndroid: false`, y poner el mismo texto en el plugin de `expo-image-picker` (R14)
- [ ] T003 [P] Agregar la foto fija de la cámara web en `assets/test/pod-photo.jpg` (R15)
- [ ] T004 [P] Crear las constantes en `src/pod/constants.ts` (`POD_PHOTO_QUALITY = 0.6`, `POD_MAX_FILE_BYTES = 10_485_760`, `POD_NEAR_RADIUS_M = 200`, `RECEIVER_NAME_MIN = 2`, `RECEIVER_NAME_MAX = 120`, `RECEIVER_ROLE_MAX = 100`, `DELIVERY_NOTES_MAX = 1000`, `POD_FILES_DIRECTORY = "pod"`, `POD_DRAFTS_FILE_NAME = "pod-drafts.json"`, `POD_STEPS`) y los tipos en `src/pod/types.ts` (`PodStep`, `CapturedFile`, `PodDraft`, `PodPayload`, `PodSendResult`, `SubmitOutcome`, según data-model.md)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: borrador, archivos, rutas, encabezado y la infraestructura de pruebas que usan todas las historias

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T005 [P] Test de `createFileStorage(fileName)` en `src/offline/file-storage.test.ts`: lee, escribe en serie y aparta un archivo ilegible como `<nombre>.corrupt-<fecha>.json` sin borrarlo (las reglas que hoy cumple `queue-storage.ts`)
- [ ] T006 Generalizar `src/offline/queue-storage.ts` en `src/offline/file-storage.ts` y `src/offline/file-storage.web.ts` con el nombre de archivo como parámetro; `src/offline/queue-store.ts` usa `createFileStorage("offline-queue.json")` y se borran `queue-storage.ts` y `queue-storage.web.ts` (R4)
- [ ] T007 [P] Test de `src/pod/pod-files.test.ts`: `keepPhoto` mueve la foto de la caché a `Paths.document/pod/<driverId>/<orderId>/photo.jpg` y devuelve `CapturedFile` con `mimeType: "image/jpeg"` y `capturedAt`; `writeSignature` escribe `signature.png` desde base64; `discardPodFiles` borra la carpeta de la orden y no falla si no existe; un error de disco se lanza con la ruta en el mensaje
- [ ] T008 Implementar `src/pod/pod-files.ts` (expo-file-system) y `src/pod/pod-files.web.ts` (data URIs en memoria) hasta que pase T007
- [ ] T009 [P] Test de `src/pod/draft-store.test.ts`: un borrador por `driverId` + `orderId`; se crea con la foto; `setStep`, `setSignature`, `setReceiver` (nombre y rol) y `setNotes` no mutan el estado anterior; `discardDraft` borra el borrador y llama a `discardPodFiles`; `releaseDraft` (al encolar) borra el borrador sin tocar los archivos; persiste en `pod-drafts.json` y se rehidrata
- [ ] T010 Implementar `usePodDraftStore` en `src/pod/draft-store.ts` (Zustand + `persist` con `createFileStorage(POD_DRAFTS_FILE_NAME)`) hasta que pase T009, y esperar su hidratación junto a la de la cola en `app/_layout.tsx`
- [ ] T011 [P] Infraestructura de pruebas: doble de `expo-camera` (`CameraView`, `useCameraPermissions`, `takePictureAsync`) en `src/test/native-doubles.ts`; orden en AT_DELIVERY con su evento `toStatus: "AT_DELIVERY"` y borradores sembrados (solo foto, foto y firma) en `src/test/order-fixtures.ts`; handlers felices de `POST /orders/{id}/pod/upload-url`, el `PUT` a la URL prefirmada y `POST /orders/{id}/pod` en `src/test/server.ts`
- [ ] T012 [P] Test de los mocks del dev build en `src/mocks/dev-orders-handlers.test.ts`: `upload-url` devuelve una URL del mismo mock, el `PUT` responde 200 y `POST /orders/{id}/pod` deja la orden en DELIVERED con su `pod` (R16)
- [ ] T013 Implementar esas rutas en `src/mocks/dev-orders-handlers.ts` hasta que pase T012
- [ ] T014 [P] Test de `src/pod/pod-header.test.tsx`: "Complete Delivery", el número de orden y el indicador con el paso actual y los hechos (con texto, no solo color); la X abre "Discard this delivery?"; "Keep editing" cierra el diálogo; "Discard" borra el borrador y vuelve a la orden activa; el botón atrás de Android en el paso 1 actúa como la X
- [ ] T015 Implementar `src/pod/step-indicator.tsx`, `src/pod/discard-dialog.tsx` (`Modal` propio, R13) y `src/pod/pod-header.tsx` hasta que pase T014; todos los botones ≥60 y texto ≥16
- [ ] T016 [P] Test de `src/pod/pod-entry.test.tsx`: sin borrador va al paso 1; con borrador, al paso guardado; con la orden en otro estado que AT_DELIVERY (contando los cambios pendientes de la cola) muestra el estado y "Back to the order"; carga con esqueleto y error con "Try again" (FR-003, FR-009)
- [ ] T017 Implementar `src/pod/pod-entry.tsx` y las rutas `app/orders/[id]/pod/_layout.tsx`, `index.tsx`, `photo.tsx`, `signature.tsx` y `confirm.tsx` (contracts/routes.md), con `src/pod/photo-screen.tsx`, `src/pod/signature-screen.tsx` y `src/pod/confirm-screen.tsx` como pantallas mínimas con `PodHeader`; cambiar `orders/[id]/pod` por la carpeta en `app/_layout.tsx` y borrar `app/orders/[id]/pod.tsx` y `src/orders/pod-placeholder.tsx`

**Checkpoint**: "Complete delivery" abre el flujo; el borrador y los archivos persisten; cada historia puede empezar

---

## Phase 3: User Story 1 - Fotografiar la carga entregada (Priority: P1) 🎯 MVP

**Goal**: el paso 1 con la cámara del mockup 15, vista previa, "Retake" / "Use photo", permisos, descarte y reanudación

**Independent Test**: con una orden en AT_DELIVERY, "Complete delivery" abre la cámara; capturar muestra la vista previa y "Use photo" guarda la foto en el borrador y abre el paso 2

### Tests for User Story 1 (MANDATORY, write first) ⚠️

- [ ] T018 [P] [US1] Test de `src/pod/photo-screen.test.tsx` con el doble de cámara: escenarios 1 a 7 de US1 (pantalla con indicaciones, "Photo will be timestamped and geotagged automatically" y "Tap to capture · Hold steady for best quality"; explicación previa al permiso; permiso negado con "Open settings"; vista previa con "Retake" y "Use photo"; "Retake" descarta; "Use photo" llama a `keepPhoto`, crea el borrador con `step: "signature"` y navega; flash apagado y encendido con su nombre accesible); sin botón de galería (FR-008); foto de más de `POD_MAX_FILE_BYTES` muestra "This photo is too large. Retake it." sin "Use photo"; foto que no se puede guardar muestra un mensaje y permite reintentar
- [ ] T019 [P] [US1] Test de reanudación y descarte en `src/pod/photo-flow.test.tsx`: escenario 8 (X → "Discard this delivery?" → la orden activa sigue en AT_DELIVERY) y escenario 9 (borrador con foto, la app se vuelve a montar y "Complete delivery" retoma en el paso 2)
- [ ] T020 [P] [US1] Playwright en `tests/pod-photo.spec.ts`: el paso 1 con la cámara web sustituta en los dos viewports del proyecto, la vista previa, y axe sin violaciones

### Implementation for User Story 1

- [ ] T021 [P] [US1] `src/pod/camera-permission.tsx`: explicación previa ("TruckConnect needs the camera to photograph the delivered cargo...") y estado negado con "Open settings" (`Linking.openSettings`)
- [ ] T022 [P] [US1] `src/pod/pod-camera.tsx`: `CameraView` trasera, encuadre de esquinas, flash (`"off"` u `"on"`) y `takePictureAsync({ quality: POD_PHOTO_QUALITY })` (R1); el fondo oscuro con tokens de `src/theme/tokens.ts`
- [ ] T023 [P] [US1] `src/pod/pod-camera.web.tsx`: sustituto con el encuadre y un disparador que devuelve `assets/test/pod-photo.jpg` (R15)
- [ ] T024 [US1] `src/pod/photo-screen.tsx`: compone `PodHeader`, permiso, cámara, vista previa y validación de tamaño hasta que pasen T018 a T020
- [ ] T025 [US1] Flujo de Maestro `.maestro/pod-photo.yaml`: orden de prueba en AT_DELIVERY, "Complete delivery", permiso de cámara, captura con la cámara virtual, "Use photo" y aserción en "Customer signature" (el PR pide a una persona `pnpm e2e:android`)

**Checkpoint**: US1 funciona y se prueba sola

---

## Phase 4: User Story 2 - Capturar la firma del receptor (Priority: P1)

**Goal**: el paso 2 del mockup 04: la foto capturada, el pad de firma, nombre y rol, la fila de ubicación y "Complete delivery"

**Independent Test**: con un borrador sembrado con foto, el paso 2 bloquea con la firma vacía o sin nombre, "Clear" borra, "Retake" vuelve a la cámara y con datos válidos guarda la firma y abre el paso 3

### Tests for User Story 2 (MANDATORY, write first) ⚠️

- [ ] T026 [P] [US2] Test de `src/pod/validation.test.ts`: `validateSignatureForm` da `signature: "empty"` sin trazos; `receiverName` `"too-short"` con menos de 2 caracteres después de recortar y `"too-long"` con más de 120; `receiverRole` `"too-long"` con más de 100; sin errores con firma, nombre de 2 a 120 y rol opcional
- [ ] T027 [P] [US2] Test de `src/pod/location-check.test.ts`: `distanceMeters` (haversine) con dos puntos conocidos; `locationCheckOf` da `near` con ≤ `POD_NEAR_RADIUS_M` (200), `far` en km por encima y `unknown` sin posición; `podLocation` usa `lastKnownLocation()` y, si no hay, `getLastKnownPositionAsync` solo con permiso ya dado, sin pedir uno nuevo (R10)
- [ ] T028 [P] [US2] Test de `src/pod/signature-pad.test.tsx`: un gesto agrega un trazo, "Clear" los vacía y el pad avisa si está vacío; nombre accesible "Signature pad"
- [ ] T029 [P] [US2] Test de `src/pod/signature-screen.test.tsx`: escenarios 1 a 8 de US2 (foto con "Photo captured", hora en Melbourne y suburbio; "Clear"; "Ask the receiver to sign"; error del nombre; límites 120 y 100; "Complete delivery" escribe la firma con `writeSignature`, guarda nombre, rol y `step: "confirm"` y navega; "Retake" conserva firma, nombre y rol; fila de ubicación verde "Location verified" con la dirección y "Within <n> m", ámbar "<n> km from the delivery address" sin bloquear, oculta sin posición; teclado sin tapar el botón); una firma que no se puede guardar muestra un mensaje y no avanza; pie "Order TC-... · 6 pallets · $336.00 to payout" con `formatAud`
- [ ] T030 [P] [US2] Playwright en `tests/pod-signature.spec.ts`: el paso 2 con un borrador sembrado en los dos viewports, firma dibujada con el mouse, y axe sin violaciones

### Implementation for User Story 2

- [ ] T031 [P] [US2] `src/pod/validation.ts` hasta que pase T026
- [ ] T032 [P] [US2] `src/pod/location-check.ts` y `src/pod/pod-location.ts` hasta que pase T027
- [ ] T033 [P] [US2] `src/pod/signature-pad.tsx` con `react-native-svg` y `PanResponder` (R2) hasta que pase T028; alto ≥ el del mockup y "Clear" ≥60
- [ ] T034 [P] [US2] `src/pod/export-signature.ts` (`Svg.toDataURL`) y `src/pod/export-signature.web.ts` (canvas, `image/png`)
- [ ] T035 [US2] `src/pod/location-row.tsx` (estado en texto y color) y `src/pod/signature-screen.tsx` hasta que pasen T029 y T030

**Checkpoint**: US2 funciona y se prueba sola con un borrador sembrado

---

## Phase 5: User Story 3 - Revisar y confirmar la entrega con red (Priority: P1)

**Goal**: el paso 3 del mockup 16 y el envío con red: subir la foto y la firma, registrar el POD y cerrar con "Delivery complete"

**Independent Test**: con un borrador completo y msw, "Submit & Mark Delivered" pide dos URL, sube dos archivos, registra el POD con el cuerpo esperado y muestra "Delivery complete"; Home tiene la orden "Delivered"

### Tests for User Story 3 (MANDATORY, write first) ⚠️

- [ ] T036 [P] [US3] Tests puros: `formatMinutesBetween` en `src/format/time.test.ts`; `podSummaryOf` y `arrivedAtOf` en `src/pod/summary.test.ts` ("Arrived" del evento AT_DELIVERY o del paso pendiente, sin fila si no hay ninguno; "Unloaded" con la hora de la foto y los minutos; rol solo si existe; pallets y `driverPayoutCents`)
- [ ] T037 [P] [US3] Test de `src/pod/send-pod.test.ts` con msw: dos `POST /orders/{id}/pod/upload-url` (`asset` `photo` con `image/jpeg` y `signature` con `image/png`, `fileSizeBytes` real), dos `PUT` sin `Authorization`, un `POST /orders/{id}/pod` con `photoKey`, `signatureKey`, `signedByName` y solo los opcionales que existen (`signedByRole` hasta 100, `notes` hasta 1000, `location`); `onKey` por cada clave; una clave ya presente no se vuelve a subir; URL vencida renovada; `done` con la orden; `retry` ante sin red, 5xx, 429 y 401; `rejected` ante 400, 403 y 404; lanza con el nombre si falta un archivo
- [ ] T038 [P] [US3] Test de `src/pod/confirm-screen.test.tsx`: escenarios 1 a 9 de US3 (tarjeta "Delivered to <suburbio>", filas, miniaturas y foto en grande, "Earnings for this order" en AUD, notas con contador y tope de 1000, "← Edit signature", botón deshabilitado y "Sending..." en una región viva tras el primer toque, "Delivery complete" y "Back to Home", borrador y archivos borrados, `["orders"]` invalidado; rechazo con mensaje y sin reintento); sin red o con un fallo reintentable, en esta historia: "Could not send. Check your connection and try again." y el borrador queda
- [ ] T039 [P] [US3] Playwright en `tests/pod-confirm.spec.ts`: el paso 3 con un borrador completo en los dos viewports, el envío con `page.route` y la confirmación, y axe sin violaciones

### Implementation for User Story 3

- [ ] T040 [P] [US3] `formatMinutesBetween` en `src/format/time.ts` y `src/pod/summary.ts` hasta que pase T036
- [ ] T041 [US3] `src/pod/send-pod.ts` con `uploadWithPresignedUrl` de `src/uploads/` y el cliente tipado (R6) hasta que pase T037
- [ ] T042 [US3] `src/pod/use-submit-pod.ts`: guarda contra el doble toque, llama a `sendPod` con `podLocation()`, y con `done` guarda la orden en `["orders", id]`, invalida `["orders"]` y borra el borrador; devuelve `SubmitOutcome`
- [ ] T043 [P] [US3] `src/pod/pod-success.tsx`: "Delivery complete", número de orden y "Back to Home" (`router.dismissTo("/")`), ≥60
- [ ] T044 [US3] `src/pod/confirm-screen.tsx` hasta que pasen T038 y T039

**Checkpoint**: US3 cierra una orden con red, de punta a punta en jest

---

## Phase 6: User Story 4 - Entregar sin red: el POD queda pendiente y se sincroniza (Priority: P2)

**Goal**: el POD sin red entra en la cola de E2 con sus archivos, la orden se ve entregada con "Pending sync" y la cola lo manda sola

**Independent Test**: sin red simulada, "Submit & Mark Delivered" encola el POD, Home muestra "Delivered" con "Pending sync" y el seguimiento para; al volver la red la cola sube, registra y la marca desaparece

**Depends on**: US1, US2 y US3 (reusa `sendPod`, `useSubmitPod` y la pantalla del paso 3; el flujo de Maestro recorre los tres pasos)

### Tests for User Story 4 (MANDATORY, write first) ⚠️

- [ ] T045 [P] [US4] Tests de la cola en `src/offline/queue-store.test.ts` y `src/pod/enqueue-pod.test.ts`: `patch` cambia un elemento sin mutar; `enqueuePod` no agrega un segundo POD de la misma orden (FR-029); cerrar un aviso no borra archivos
- [ ] T046 [P] [US4] Tests del borrador rechazado en `src/pod/draft-store.test.ts` y `src/pod/pod-entry.test.tsx`: `restoreRejectedPod` deja el borrador en `step: "confirm"` con foto, firma, nombre, rol y notas, sin claves de subida, y reemplaza un borrador previo de la orden; `expiresAt` es `null` con la orden en AT_DELIVERY y rechazo + `POD_REJECTED_DRAFT_RETENTION_DAYS` (7) con la orden en otro estado o desconocida; `purgeExpiredDrafts(now)` borra los vencidos con su carpeta y deja los demás; corre al hidratar el store y al volver la app al frente; abrir el flujo con la orden en AT_DELIVERY pone `expiresAt` en `null` (FR-028)
- [ ] T047 [P] [US4] Tests del envío desde la cola en `src/offline/pod-sender.test.ts` (msw) y `src/offline/drain.test.ts`: `done` borra los archivos; `retry` guarda las claves ya subidas con `patch`; `rejected` con la orden DELIVERED y con `pod` cuenta como `done` (R8); con la orden en AT_DELIVERY, aviso "Order TC-...: your proof of delivery was not accepted. Open the order to send it again." y borrador sin vencimiento; con la orden cancelada, en otro estado, o 403/404, aviso "... was cancelled / is now ... / is no longer assigned to you. Your proof of delivery was not sent. The photo and signature are kept on this phone for 7 days." y borrador que vence; el drenado llama a `onDropped` con los elementos arrastrados por un rechazo y la orden real
- [ ] T048 [P] [US4] Test de `src/offline/pending.test.ts` y `src/tracking/use-tracking-sync.test.tsx`: con un POD en la cola la orden queda DELIVERED con `hasPendingSync` y `pendingDelivery`; el seguimiento se detiene
- [ ] T049 [P] [US4] Test de integración en `src/pod/pod-offline.test.tsx`: escenarios 1 a 11 de US4 (sin red encola y muestra "Saved. It will sync when you're back online"; 5xx, 429 y sin red al enviar encolan; Home con "Delivered" y "Pending sync"; AT_DELIVERY pendiente sale antes que el POD; foto ya subida no se sube de nuevo; éxito borra archivos; rechazo con la orden en AT_DELIVERY vuelve al paso 3 con todo cargado; rechazo con la orden cancelada guarda el borrador 7 días y luego lo borra; la orden que vuelve a AT_DELIVERY retoma sin vencimiento; la cola, los borradores y los archivos sobreviven a remontar la app; logout no borra el POD); con un cambio de la orden en la cola, "Submit" encola directo; un POD arrastrado por el rechazo de un cambio anterior vuelve a ser borrador; un rechazo con red y la orden fuera de AT_DELIVERY (US3, escenario 8) deja el borrador con vencimiento

### Implementation for User Story 4

- [ ] T050 [US4] Sumar `PodPayload` a `QueuedPayload`, `order: Order | null` al resultado `rejected` de `SendResult` y `onDropped` a `DrainDeps` en `src/offline/types.ts` y `src/offline/drain.ts`; `src/offline/order-status-sender.ts` devuelve la orden real que leyó
- [ ] T051 [US4] `patch` en `src/offline/queue-store.ts` y `src/pod/enqueue-pod.ts` hasta que pase T045
- [ ] T052 [US4] `restoreRejectedPod` y `purgeExpiredDrafts` en `src/pod/draft-store.ts` con `POD_REJECTED_DRAFT_RETENTION_DAYS = 7` en `src/pod/constants.ts`; `src/pod/use-purge-expired-drafts.ts` montado en `app/(tabs)/_layout.tsx`; `expiresAt` en `null` al abrir el flujo en `src/pod/pod-entry.tsx`; hasta que pase T046
- [ ] T053 [US4] `src/offline/pod-sender.ts` y su registro, con `onDropped` conectado a `restoreRejectedPod`, en `src/offline/use-queue-drain.ts` hasta que pase T047
- [ ] T054 [US4] `pendingDelivery` en `src/offline/pending.ts` y las órdenes con pendientes aplicados en `src/tracking/use-tracking-sync.ts` hasta que pase T048
- [ ] T055 [US4] El camino de la cola en `src/pod/use-submit-pod.ts` (sin red, `retry`, o un cambio de la orden en la cola → `enqueuePod` con las claves obtenidas y `releaseDraft`; un rechazo con red y la orden fuera de AT_DELIVERY pone el vencimiento del borrador) y el texto "Saved. It will sync when you're back online" en `src/pod/pod-success.tsx`, hasta que pase T049
- [ ] T056 [US4] Flujo de Maestro `.maestro/pod-offline.yaml`: los tres pasos en modo avión, Home con "Pending sync", salir del modo avión y la marca desaparece (el PR pide a una persona `pnpm e2e:android`)

**Checkpoint**: ningún POD se pierde sin red ni por un rechazo; todas las historias funcionan

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: lo que tiene sentido con todas las historias juntas

- [ ] T057 Flujo de Maestro `.maestro/pod.yaml`: los tres pasos con red hasta "Delivery complete" y Home con la orden "Delivered"
- [ ] T058 [P] Actualizar `docs/plan-maestro.md`: traspaso de E3 a E6 (cómo suma un `kind` con archivos: `patch`, carpeta por orden, `onDropped` y un envío rechazado que vuelve a ser borrador) y el hueco 6 con el POD
- [ ] T059 Recorrer `specs/104-pod/quickstart.md` de punta a punta y anotar en el PR lo que solo una persona puede verificar en el emulador

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias
- **Foundational (Phase 2)**: depende de Setup; bloquea todas las historias
- **US1, US2 y US3**: dependen solo de Foundational y pueden ir en paralelo; no comparten archivos (cada una tiene su pantalla, su spec de Playwright y sus módulos)
- **US4**: depende de US1, US2 y US3
- **Polish**: depende de todas las historias

### Within Each User Story

- Los tests se escriben primero y fallan antes de implementar
- Módulos puros antes que pantallas; la pantalla al final

### Parallel Opportunities

- Setup: T003 y T004
- Foundational: T005, T007, T009, T011, T012, T014 y T016 (tests en archivos distintos)
- Después de Foundational: US1, US2 y US3 a la vez

---

## Parallel Example: User Story 2

```bash
# Tests de US2 a la vez:
Task: "Test de src/pod/validation.test.ts"
Task: "Test de src/pod/location-check.test.ts"
Task: "Test de src/pod/signature-pad.test.tsx"

# Módulos de US2 a la vez:
Task: "src/pod/validation.ts"
Task: "src/pod/location-check.ts y src/pod/pod-location.ts"
Task: "src/pod/signature-pad.tsx"
```

---

## Implementation Strategy

### MVP First

1. Setup + Foundational
2. US1, US2 y US3: el POD con red, de punta a punta
3. **STOP and VALIDATE**: un POD real cierra una orden

### Incremental Delivery

1. Setup + Foundational → el flujo se abre y persiste
2. US1 → foto
3. US2 → firma
4. US3 → envío con red (la entrega se puede cerrar)
5. US4 → sin red (la regla 3 del producto)
6. Polish → Maestro completo y traspaso a E6

---

## Notes

- [P] = archivos distintos, sin dependencias pendientes
- Cada PR que toca algo nativo (US1, US4, Polish) dice que una persona debe correr `pnpm e2e:android`; ningún flujo se da por pasado sin correrlo
- El PR de Setup/US1 justifica `expo-camera` en una línea (R1) y avisa que hace falta un dev build nuevo
- Las capturas de Playwright cambian por las pantallas nuevas del POD; el PR dice cuáles
