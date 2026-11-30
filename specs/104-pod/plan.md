# Implementation Plan: POD (prueba de entrega)

**Branch**: `spec-104` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Generated with**: fabrica 0.5.30, Spec Kit 1.2.2

**Input**: Feature specification from `/specs/104-pod/spec.md`

## Summary

E3 reemplaza la pantalla provisoria del POD de E2 por el flujo de los mockups
15, 04 y 16: foto de la carga, firma del receptor y confirmación. Con red, la
app sube los dos archivos a R2 y registra el POD, y el back pasa la orden a
DELIVERED. Sin red, el POD entra en la cola offline de E2 con sus archivos en
disco y la orden se ve entregada con "Pending sync".

Técnicamente:

- Una cámara propia con `expo-camera`, la única dependencia nueva (R1). La
  firma se dibuja con `react-native-svg` y `PanResponder` y se exporta a PNG
  sin otra dependencia (R2).
- Un borrador por orden, persistido en un archivo, con los archivos del POD
  en una carpeta del directorio de documentos (R4). Así un cierre accidental
  no pierde la firma (aclaración 2).
- Cada paso es una ruta bajo `app/orders/[id]/pod/` (R5).
- Un solo `sendPod` hace subir y registrar, lo use la pantalla con red o la
  cola sin ella (R6). La cola suma el `kind: "pod"`, un `patch` para recordar
  las claves ya subidas, y un POD rechazado vuelve a ser el borrador de la
  orden, que vence a los 7 días si la orden ya no está en AT_DELIVERY (R7, R8).
- `applyPendingChanges` y `useTrackingSync` aprenden que un POD encolado es
  una entrega: la orden deja de estar en curso y el GPS para (R9).

## Technical Context

**Language/Version**: TypeScript strict (~6.0), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58 (dev build), Expo Router, TanStack Query v5, Zustand, `openapi-fetch` con tipos de `pnpm gen:api`. Ya instalados y reusados: `react-native-svg`, `expo-file-system`, `expo-location`, `expo-network`. Nueva, con `pnpm exec expo install`: `expo-camera` (R1)

**Storage**: borradores en `pod-drafts.json` y archivos del POD en `Paths.document/pod/<driverId>/<orderId>/`; la cola sigue en `offline-queue.json`. En web, `localStorage` y archivos en memoria (R4)

**Testing**: jest-expo + Testing Library v14 + msw (`src/test/server.ts`), con `expo-camera` y los archivos reemplazados por dobles en el borde. Playwright + axe sobre Expo web con la cámara sustituta. Maestro en el emulador para cámara, permisos y modo avión (R16)

**Target Platform**: Android (dev build) como plataforma real; Expo web como aproximación para Playwright y el ui-reviewer

**Project Type**: mobile-app

**Performance Goals**: el flujo completo en menos de 90 s sin contar la firma (SC-001); con red, de "Submit & Mark Delivered" a la confirmación en menos de 10 s en 4G (SC-005); sin red, la confirmación es inmediata

**Constraints**: ningún POD se pierde ni se registra dos veces (SC-002, SC-003); archivos de 10 MB o menos; áreas táctiles ≥60 y texto ≥16 (SC-004); UI en inglés; horas en `Australia/Melbourne` y dinero en AUD desde centavos; solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md)

**Scale/Scope**: 5 conductores, pocas entregas por día; 4 rutas nuevas (entrada y tres pasos), un tipo nuevo en la cola, cambios chicos en `pending.ts`, `use-tracking-sync.ts` y `use-queue-drain.ts`

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio / regla                       | Cómo lo cumple el plan                                                                                                                                                                                                                                                     | Estado |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Test-first                           | Cada historia arranca con sus tests desde los escenarios. En Foundational, el borrador, los archivos, `validateSignatureForm`, `locationCheckOf` y `podSummaryOf` tienen su test antes que su código                                                                       | OK     |
| II. Historias independientes            | Foundational deja el borrador, los archivos, las rutas y el encabezado con pasos. US1, US2 y US3 dependen solo de eso: cada una prueba su pantalla con un borrador sembrado. US4 depende de US3 (reusa `sendPod` y el botón de enviar). Se declara en las tareas           | OK     |
| III. Spec fija                          | El plan no cambia la spec. Las rutas por paso, la pantalla de confirmación y el diálogo propio son detalles de FR-002, FR-009 y FR-023                                                                                                                                     | OK     |
| Types (mandatory)                       | `PodStep`, `CapturedFile`, `PodDraft`, `SignatureFormErrors`, `LocationCheck`, `PodSummary`, `PodPayload`, `PodSendResult` y `SubmitOutcome` como uniones discriminadas o tipos cerrados ([data-model.md](./data-model.md))                                                | OK     |
| Magic values (mandatory)                | `POD_PHOTO_QUALITY`, `POD_MAX_FILE_BYTES`, `POD_NEAR_RADIUS_M`, `RECEIVER_NAME_MIN/MAX`, `RECEIVER_ROLE_MAX`, `DELIVERY_NOTES_MAX`, `POD_FILES_DIRECTORY`, `POD_DRAFTS_FILE_NAME` y `POD_REJECTED_DRAFT_RETENTION_DAYS` con nombre; los límites salen del contrato         | OK     |
| Errors (mandatory)                      | `sendPod` devuelve cada fallo como resultado; solo lanza si falta un archivo, con su nombre. Un borrador o una foto que no se pueden guardar muestran un mensaje y se registran. Un POD rechazado avisa y vuelve a ser borrador; nunca se pierde la evidencia en silencio. | OK     |
| State & purity (mandatory)              | Validación, distancia, resumen, `applyPendingChanges` y la clasificación de resultados son puras. Borradores y cola se actualizan de forma inmutable en sus stores                                                                                                         | OK     |
| Dependencies (mandatory)                | Una nueva, `expo-camera`, justificada en R1. La firma no suma dependencias (R2)                                                                                                                                                                                            | OK     |
| Packages (mandatory)                    | `pnpm exec expo install expo-camera`                                                                                                                                                                                                                                       | OK     |
| Native projects / dev build (mandatory) | El permiso de cámara va en el config plugin de `expo-camera` en `app.json` (R14); nada a mano en `android/`. El PR de US1 avisa que hace falta un dev build nuevo                                                                                                          | OK     |
| Routing                                 | `app/orders/[id]/pod/*` solo compone pantallas de `src/pod/` ([contracts/routes.md](./contracts/routes.md))                                                                                                                                                                | OK     |
| Styles (mandatory)                      | Colores, tamaños y fuentes de `src/theme/tokens.ts`. El paso 1 usa el fondo oscuro del mockup con tokens existentes (`slate900`); si falta uno, se agrega a `tokens.ts`, no se escribe un hex en el componente                                                             | OK     |
| Driver ergonomics (mandatory)           | Disparador, flash, X, "Retake", "Use photo", "Clear", "Complete delivery", "Submit & Mark Delivered" y "Edit signature" ≥60; todo texto ≥16 aunque el mockup dibuje etiquetas de 11 a 13 px                                                                                | OK     |
| Accessibility (mandatory)               | Cada botón con `accessibilityRole` y nombre; el disparador, el flash y la X con `accessibilityLabel`; el estado del envío y "Pending sync" en una región viva; la fila de ubicación y los pasos hechos dicen su estado en texto, no solo en color                          | OK     |
| Components                              | Antes de un componente propio se miró `@expo/ui`: no tiene cámara ni pad de firma. El diálogo de descarte es un `Modal` propio porque `Alert` no anda en web (R13)                                                                                                         | OK     |
| Platform code                           | `pod-camera.tsx` / `pod-camera.web.tsx`, `export-signature.ts` / `.web.ts`, `pod-files.ts` / `.web.ts`, `file-storage.ts` / `.web.ts`, sin `Platform.OS` sueltos                                                                                                           | OK     |
| The contract (mandatory)                | Solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md), con el cliente tipado; los cuerpos con tipos de `schema.d.ts`                                                                                                                                    | OK     |
| Server state (mandatory)                | La orden sigue en Query. El borrador guarda lo que el conductor capturó, no datos del servidor; el resumen se deriva de la orden y el borrador                                                                                                                             | OK     |
| Errors / 429 (mandatory)                | 429 y 5xx al enviar encolan el POD, nunca lo descartan; el paso 1 y la entrada tienen estados de error y carga                                                                                                                                                             | OK     |
| Money and time (mandatory)              | `formatAud` y `formatMelbourneTime`; `formatMinutesBetween` se suma a `src/format/time.ts`                                                                                                                                                                                 | OK     |
| Offline (mandatory where it applies)    | El POD sin red se encola con sus archivos y se muestra "Pending sync" (US4); el borrador sobrevive cierres (FR-009)                                                                                                                                                        | OK     |
| Uploads                                 | `uploadWithPresignedUrl` de E5: URL prefirmada, `PUT` sin Bearer y registro; una URL vencida se pide de nuevo                                                                                                                                                              | OK     |
| Permissions (mandatory)                 | La cámara se pide al abrir el paso 1, después de una explicación; negada, la pantalla explica y ofrece "Open settings". La ubicación no se pide nunca: se usa si ya está dada (R10)                                                                                        | OK     |
| Background location                     | `useTrackingSync` para el seguimiento con un POD encolado (R9)                                                                                                                                                                                                             | OK     |
| Tests: jest (mandatory)                 | Consultas por rol y texto; HTTP con msw en los paths del contrato, incluido el `PUT` a la URL prefirmada; solo se reemplazan `expo-camera` y los archivos                                                                                                                  | OK     |
| Maestro (mandatory when native)         | `.maestro/pod.yaml` y `.maestro/pod-offline.yaml` con los mocks del dev build (R16)                                                                                                                                                                                        | OK     |

Re-check después de la Fase 1: sin cambios, sin desvíos.

## Project Structure

### Documentation (this feature)

```text
specs/104-pod/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api-usage.md
│   ├── routes.md
│   └── pod-queue.md             # extiende la cola de E2
├── checklists/requirements.md
└── tasks.md                     # /fabrica:tasks
```

### Source Code (repository root)

```text
app.json                         # config plugin de expo-camera; texto de cámara compartido (R14)
assets/test/pod-photo.jpg        # foto fija de la cámara web (R15)

app/
├── _layout.tsx                  # orders/[id]/pod pasa a ser una carpeta
└── orders/[id]/pod/
    ├── _layout.tsx              # Stack sin encabezado
    ├── index.tsx                # PodEntry: reanuda o empieza
    ├── photo.tsx                # PodPhotoScreen
    ├── signature.tsx            # PodSignatureScreen
    └── confirm.tsx              # PodConfirmScreen
                                 # (se borra app/orders/[id]/pod.tsx)

src/
├── pod/
│   ├── constants.ts             # POD_* y límites del contrato
│   ├── types.ts                 # PodStep, CapturedFile, PodDraft, PodSummary, SubmitOutcome
│   ├── draft-store.ts           # usePodDraftStore (Zustand + persist)
│   ├── pod-files.ts             # carpeta por orden, keepPhoto, writeSignature, discardPodFiles
│   ├── pod-files.web.ts
│   ├── validation.ts            # validateSignatureForm
│   ├── location-check.ts        # distanceMeters, locationCheckOf
│   ├── pod-location.ts          # podLocation (R10)
│   ├── summary.ts               # podSummaryOf, arrivedAtOf
│   ├── send-pod.ts              # sendPod (R6)
│   ├── enqueue-pod.ts           # enqueuePod (R7)
│   ├── use-submit-pod.ts        # con red directo, si no a la cola
│   ├── pod-entry.tsx            # FR-003 y reanudación
│   ├── pod-header.tsx           # X, "Complete Delivery", número y pasos
│   ├── step-indicator.tsx
│   ├── discard-dialog.tsx       # R13
│   ├── pod-camera.tsx           # CameraView + encuadre (R1)
│   ├── pod-camera.web.tsx       # sustituto (R15)
│   ├── camera-permission.tsx    # explicación previa y permiso negado
│   ├── photo-screen.tsx
│   ├── signature-pad.tsx        # react-native-svg + PanResponder (R2)
│   ├── export-signature.ts      # Svg.toDataURL
│   ├── export-signature.web.ts  # canvas
│   ├── location-row.tsx         # "Location verified" (FR-015)
│   ├── signature-screen.tsx
│   ├── confirm-screen.tsx
│   ├── pod-success.tsx          # "Delivery complete" / "Saved..."
│   └── *.test.ts(x)
├── offline/
│   ├── types.ts                 # suma PodPayload
│   ├── queue-store.ts           # suma patch
│   ├── drain.ts                 # DrainDeps suma onDropped (R8)
│   ├── file-storage.ts          # generaliza queue-storage.ts (R4)
│   ├── file-storage.web.ts
│   ├── pending.ts               # pendingDelivery (R9)
│   ├── pod-sender.ts            # sender de kind "pod" (R8)
│   └── use-queue-drain.ts       # registra el sender de POD
├── tracking/
│   └── use-tracking-sync.ts     # lee las órdenes con los pendientes aplicados (R9)
├── orders/
│   └── pod-placeholder.tsx      # se borra
├── format/
│   └── time.ts                  # formatMinutesBetween
├── mocks/
│   └── dev-orders-handlers.ts   # upload-url, PUT y POST /pod (R16)
└── test/
    ├── native-doubles.ts        # doble de expo-camera
    ├── order-fixtures.ts        # orden en AT_DELIVERY con su evento, borradores
    └── server.ts                # handlers felices del POD

tests/pod.spec.ts                # los tres pasos en los dos viewports, axe
.maestro/pod.yaml
.maestro/pod-offline.yaml
```

**Structure Decision**: una sola app Expo, como en las épicas anteriores. El
POD tiene su carpeta `src/pod/`: pantallas, borrador, archivos y envío. Lo que
toca la cola compartida (`pod-sender.ts`, `patch`, `pendingDelivery`) vive en
`src/offline/`, junto al resto de la cola, para que E6 encuentre en un solo
lugar cómo suma un `kind` con archivos.

## Complexity Tracking

Sin desvíos del Constitution Check.
