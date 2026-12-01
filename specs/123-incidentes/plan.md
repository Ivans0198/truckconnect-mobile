# Implementation Plan: Incidentes

**Branch**: `spec-123` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Generated with**: fabrica 0.5.32, Spec Kit 1.2.2

**Input**: Feature specification from `/specs/123-incidentes/spec.md`

## Summary

E6 agrega la mitad del módulo de incidentes que le toca al conductor: el
formulario para reportar, "My incidents" y el detalle de un reporte. No hay
mockup: las pantallas siguen `design-system.md` y el lenguaje de E2 a E5. Con
red, la app sube la evidencia a R2 al enviar y registra el reporte. Sin red,
el reporte entra en la cola offline de E2 con sus archivos en disco y aparece
con "Pending sync". Si el back lo rechaza, vuelve a ser un borrador.

Técnicamente:

- Sin dependencias nuevas. La evidencia se elige con la cámara del sistema y
  el selector de archivos que ya usa compliance, movidos a `src/uploads/`
  para compartirlos (R7).
- La cola aprende **carriles** (R1): un incidente tiene el suyo y nunca
  espera ni arrastra cambios de una orden. El aviso de la cola pasa a ser una
  unión `order` | `incident` (R2). Son los dos únicos cambios a código de E2.
- Un solo `sendIncident` sube y registra, lo use el formulario o la cola, y
  guarda cada `fileKey` con `patch` para no subir dos veces (R3, R4).
- Los archivos se copian al enviar a una carpeta por reporte (R5). Un rechazo
  desde la cola vuelve a ser borrador persistido (R6), que vence a los 15
  días; el plazo sale de `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` y la
  limpieza corre al abrir la app y al volver al frente, como el POD (R15).
- La lista es una `FlatList` paginada con `useInfiniteQuery`, que siempre manda
  `page` y `limit`, con los locales ("Not sent", "Pending sync") arriba (R10).
- Los campos que la retención deja en `null` pasan siempre por funciones de
  rótulo puras (R12).

## Technical Context

**Language/Version**: TypeScript strict (~6.0), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58 (dev build), Expo Router, TanStack Query v5, Zustand, `openapi-fetch` con tipos de `pnpm gen:api`. Ya instalados y reusados: `expo-image-picker`, `expo-document-picker`, `expo-file-system`, `expo-linking`, `expo-network`. Ninguna nueva

**Storage**: borradores rechazados en `incident-drafts.json`, con su `expiresAt`; evidencia de reportes encolados o rechazados en `Paths.document/incidents/<driverId>/<reportId>/`; la cola sigue en `offline-queue.json`. En web, `localStorage` y archivos en memoria (R5, R6)

**Testing**: jest-expo + Testing Library v14 + msw (`src/test/server.ts`), con los selectores de archivos y el disco reemplazados por dobles en el borde. Playwright + axe sobre Expo web con `page.route`. Maestro en el emulador para cámara, permisos y modo avión (R14)

**Target Platform**: Android (dev build) como plataforma real; Expo web como aproximación para Playwright y el ui-reviewer

**Project Type**: mobile-app

**Performance Goals**: un reporte con una foto en menos de 2 minutos (SC-001); sin red, la confirmación es inmediata

**Constraints**: ningún reporte se pierde por un error temporal ni se registra dos veces (SC-002, SC-003); nunca se manda `reasonOther` con un motivo distinto de `OTHER` (SC-004); 5 archivos de 10 MB como máximo (50 MB por reporte); un borrador rechazado nunca se borra antes de su plazo configurado (SC-007); áreas táctiles ≥60 y texto ≥16 (SC-006); UI en inglés; fechas en `Australia/Melbourne`; solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md)

**Scale/Scope**: 5 conductores, pocos reportes por semana; 3 rutas nuevas, un tipo nuevo en la cola, dos generalizaciones de la cola (carril y aviso), tres accesos en pantallas existentes (Home, orden en curso, perfil)

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio / regla                    | Cómo lo cumple el plan                                                                                                                                                                                                                                                                                                                                                    | Estado |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Test-first                        | Cada historia arranca con sus tests desde los escenarios. En Foundational, `laneOf`, los avisos por clave, `applyPendingChanges` sin incidentes, `validateIncidentForm`, `validateEvidenceFile` y los rótulos tienen su test antes que su código                                                                                                                          | OK     |
| II. Historias independientes         | Foundational deja carriles, tipos, validación, rótulos, claves de consulta, selectores movidos, `sendIncident`, archivos y rutas. US1, US2 y US3 dependen solo de eso: US2 y US3 se prueban con datos del back simulado. US4 depende de US1 (el botón de enviar) y de US2 (las filas de la lista). US5 depende de US4. Ninguna historia en paralelo toca el mismo archivo | OK     |
| III. Spec fija                       | El plan no cambia el comportamiento de la spec. Al planear, la historia 4 se partió en dos (US4 sin red, US5 rechazo) para que ninguna pase de 12 tareas; los escenarios son los mismos                                                                                                                                                                                   | OK     |
| Types (mandatory)                    | `IncidentForm`, `FormValidation`, `EvidenceCheck`, `IncidentPayload`, `QueuedEvidence`, `QueueNotice`, `IncidentSendResult`, `SubmitIncidentOutcome`, `RejectedIncidentDraft` y `LocalIncidentRow` como uniones o tipos cerrados ([data-model.md](./data-model.md))                                                                                                       | OK     |
| Magic values (mandatory)             | Límites del contrato, `INCIDENT_MAX_EVIDENCE_FILES`, `INCIDENTS_PAGE_LIMIT`, `INCIDENT_FILES_DIRECTORY`, `INCIDENT_DRAFTS_FILE_NAME` `INCIDENT_PHOTO_QUALITY` e `INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT` con nombre. El plazo de vencimiento no es un literal en el código: sale de la configuración de la app (R15)                                                       | OK     |
| Errors (mandatory)                   | `sendIncident` devuelve cada fallo como resultado; solo lanza si falta un archivo, con su ruta. Un archivo que no se copia muestra un mensaje y no encola a medias. Un rechazo avisa y vuelve a ser borrador; nada se pierde en silencio                                                                                                                                  | OK     |
| State & purity (mandatory)           | Carril, validación, rótulos y filas locales son puros. Cola y borradores se actualizan de forma inmutable en sus stores                                                                                                                                                                                                                                                   | OK     |
| Dependencies (mandatory)             | Ninguna nueva                                                                                                                                                                                                                                                                                                                                                             | OK     |
| Secrets (mandatory)                  | `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` es un número público, no un secreto: puede ir en el bundle (R15)                                                                                                                                                                                                                                                              | OK     |
| Packages / native / dev build        | No cambia `app.json` ni suma módulos nativos; el dev build actual sirve                                                                                                                                                                                                                                                                                                   | OK     |
| Routing                              | `app/incidents/*` solo compone pantallas de `src/incidents/` ([contracts/routes.md](./contracts/routes.md))                                                                                                                                                                                                                                                               | OK     |
| Styles (mandatory)                   | Colores, tamaños y fuentes de `src/theme/tokens.ts`. Las etiquetas de estado usan los semánticos existentes; si falta uno, se agrega a `tokens.ts`                                                                                                                                                                                                                        | OK     |
| Driver ergonomics (mandatory)        | Botones, filas, selectores, X de las miniaturas y opciones de las listas ≥60; todo texto ≥16, incluidos contadores y etiquetas                                                                                                                                                                                                                                            | OK     |
| Accessibility (mandatory)            | Cada botón con `accessibilityRole` y nombre; la X de cada miniatura con `accessibilityLabel` ("Remove <nombre>"); el envío, "Pending sync" y los avisos en una región viva; el estado del reporte en texto, no solo en color                                                                                                                                              | OK     |
| Components                           | Los selectores de motivo y orden siguen el patrón de `TypePicker` de compliance; el descarte usa `ConfirmDialog`; la lista es `FlatList`. `@expo/ui` no aporta nada que el proyecto no tenga ya                                                                                                                                                                           | OK     |
| Platform code                        | `pick-file.ts` / `.web.ts` e `incident-files.ts` / `.web.ts`, sin `Platform.OS` sueltos                                                                                                                                                                                                                                                                                   | OK     |
| The contract (mandatory)             | Solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md), con el cliente tipado; tipos de `schema.d.ts`; sin `driverId`                                                                                                                                                                                                                                   | OK     |
| Server state (mandatory)             | Lista y detalle en Query (`["incidents", ...]`). Los pendientes y los rechazados viven en sus stores y se muestran al lado, sin copiarse a Query                                                                                                                                                                                                                          | OK     |
| Errors / 429 (mandatory)             | 429 y 5xx al enviar encolan, nunca descartan; lista y detalle con estados de carga, vacío y error con "Try again"                                                                                                                                                                                                                                                         | OK     |
| Money and time (mandatory)           | Fechas con el formateador de Melbourne existente; no hay dinero                                                                                                                                                                                                                                                                                                           | OK     |
| Offline (mandatory where it applies) | El incidente sin red se encola con su evidencia y se ve "Pending sync" (US4); un rechazo vuelve a borrador con su plazo visible y se borra solo al vencer, nunca antes (US5, R15)                                                                                                                                                                                         | OK     |
| Uploads                              | `uploadWithPresignedUrl`: URL prefirmada, `PUT` sin Bearer y registro; una URL vencida se pide de nuevo                                                                                                                                                                                                                                                                   | OK     |
| Permissions (mandatory)              | La cámara se pide al tocar "Take photo", después de `CameraRationale`; negada, el formulario lo explica y ofrece los ajustes. "Choose file" no pide permisos                                                                                                                                                                                                              | OK     |
| Tests: jest (mandatory)              | Consultas por rol y texto; HTTP con msw en los paths del contrato, incluido el `PUT`; solo se reemplazan los selectores y el disco                                                                                                                                                                                                                                        | OK     |
| Maestro (mandatory when native)      | `.maestro/incident-report.yaml` e `.maestro/incident-offline.yaml` con los mocks del dev build (R14)                                                                                                                                                                                                                                                                      | OK     |

Re-check después de la Fase 1: sin cambios, sin desvíos.

## Project Structure

### Documentation (this feature)

```text
specs/123-incidentes/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api-usage.md
│   ├── routes.md
│   └── incident-queue.md        # extiende la cola de E2 y E3
├── checklists/requirements.md
└── tasks.md                     # /fabrica:tasks
```

### Source Code (repository root)

```text
app/
├── _layout.tsx                  # registra incidents/new, incidents/index, incidents/[id]
├── (tabs)/_layout.tsx           # monta useIncidentDraftPurge junto al del POD
└── incidents/
    ├── new.tsx                  # ReportIncidentScreen
    ├── index.tsx                # MyIncidentsScreen
    └── [id].tsx                 # IncidentDetailScreen

src/
├── incidents/
│   ├── constants.ts             # límites del contrato y de la app
│   ├── types.ts                 # IncidentForm, EvidenceFile, resultados, filas locales
│   ├── labels.ts                # motivos, estados, reasonTextOf, isRedacted (R12)
│   ├── validation.ts            # validateIncidentForm, validateEvidenceFile (R8)
│   ├── use-incident-form.ts     # estado del formulario; setReason borra reasonOther
│   ├── query-keys.ts            # ["incidents", ...]
│   ├── list-query.ts            # useMyIncidents (R10)
│   ├── detail-query.ts          # useIncident (R11)
│   ├── incident-files.ts        # copyEvidence, discardIncidentFiles (R5)
│   ├── incident-files.web.ts
│   ├── send-incident.ts         # sendIncident (R3)
│   ├── enqueue-incident.ts
│   ├── use-submit-incident.ts   # con red directo, si no a la cola (R4)
│   ├── draft-store.ts           # borradores rechazados, vencimiento y limpieza (R6, R15)
│   ├── config.ts                # resolveDraftRetentionDays, INCIDENT_DRAFT_RETENTION_DAYS (R15)
│   ├── draft-expiry.ts          # daysUntilDeletion, deletionTextOf, isExpired (R15)
│   ├── use-incident-draft-purge.ts
│   ├── local-rows.ts            # filas "Not sent" y "Pending sync"
│   ├── report-incident-screen.tsx
│   ├── reason-picker.tsx
│   ├── order-picker.tsx
│   ├── evidence-section.tsx     # miniaturas, X, "Take photo", "Choose file", tope
│   ├── my-incidents-screen.tsx
│   ├── incident-row.tsx
│   ├── incident-detail-screen.tsx
│   ├── evidence-viewer.tsx      # foto en grande, PDF al visor
│   ├── status-badge.tsx
│   ├── incident-notice.tsx      # aviso `incident` (Home y lista)
│   └── *.test.ts(x)
├── uploads/
│   ├── pick-file.ts             # movido de compliance; chooseFile(types), sizeBytes (R7)
│   ├── pick-file.web.ts         # takePhoto con foto fija
│   └── camera-rationale.tsx     # movido de compliance; texto como prop
├── compliance/                  # importa los selectores desde src/uploads/
├── offline/
│   ├── lane.ts                  # laneOf (R1)
│   ├── types.ts                 # IncidentPayload, QueueNotice como unión
│   ├── queue-store.ts           # avisos por clave; patch acepta incidentes
│   ├── drain.ts                 # carriles en vez de orderId
│   ├── pending.ts               # ignora incidentes
│   ├── incident-sender.ts       # sender de kind "incident"
│   └── use-queue-drain.ts       # registra el sender y restaura rechazados
├── orders/
│   ├── home-screen.tsx          # botón "Report incident" y aviso `incident`
│   ├── active-order-screen.tsx  # botón "Report incident"; solo avisos `order`
│   └── queue-notice-banner.tsx  # recibe solo avisos `order`
├── profile/
│   └── profile-screen.tsx       # fila "My incidents"
├── mocks/
│   └── dev-incidents-handlers.ts
└── test/
    ├── incident-fixtures.ts     # incidente normal, redactado, con PDF, páginas
    └── server.ts                # handlers felices de incidentes

tests/incident-report.spec.ts     # US1, y estados de US4 y US5
tests/my-incidents.spec.ts       # US2, y filas de US4 y US5
tests/incident-detail.spec.ts    # US3
.maestro/incident-report.yaml
.maestro/incident-offline.yaml
```

**Structure Decision**: una sola app Expo, como en las épicas anteriores.
Incidentes tiene su carpeta `src/incidents/`. Lo que toca la cola compartida
(`lane.ts`, `incident-sender.ts`, los avisos) vive en `src/offline/`, junto al
resto de la cola. Los selectores de archivos pasan a `src/uploads/` porque ya
los usan dos features.

## Complexity Tracking

Sin desvíos del Constitution Check.
