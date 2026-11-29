# Implementation Plan: Órdenes y run activo

**Branch**: `spec-84` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Generated with**: fabrica 0.5.30, Spec Kit 1.2.2

**Input**: Feature specification from `/specs/84-ordenes-run-activo/spec.md`

## Summary

E2 pone las órdenes en la app. Home pasa a ser el mockup 10: "Your day" con
"Start Day" y la lista de hoy. El detalle (mockup 11) permite aceptar o
rechazar, y la orden activa (mockup 03) avanza el viaje paso a paso hasta el
POD. Debajo hay dos piezas que no se ven: la cola offline de la app, que E3 y
E6 van a reusar, y el seguimiento GPS en segundo plano.

Técnicamente:

- El ciclo del viaje es una tabla pura (`src/orders/lifecycle.ts`) que leen
  Home, la orden activa y la cola.
- "Accept & Start" es una secuencia reanudable: empieza el día si hace falta,
  acepta y arranca el viaje. Cada paso mira el estado real antes de correr
  ([research.md](./research.md) R3).
- La pestaña Home pasa a ser un Stack, para que la orden activa tenga la barra
  del mockup (R4).
- La cola es una sola, genérica, en un store de Zustand persistido a un
  archivo con `expo-file-system`. Lo que se muestra se deriva aplicando los
  cambios pendientes a la orden de Query (R6).
- El seguimiento usa `expo-location` con una tarea de `expo-task-manager`, y
  manda solo la posición más reciente de cada entrega (R8, aclaración 1). Un
  hook en el layout de las pestañas decide si debe correr (R9).
- Entran cuatro dependencias nativas, con un dev build nuevo y dos flujos de
  Maestro.

## Technical Context

**Language/Version**: TypeScript strict (~6.0), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58 (dev build), Expo Router, TanStack Query v5, Zustand, `openapi-fetch` con tipos de `pnpm gen:api`, `react-native-svg` y `expo-file-system` (ya instalados). Nuevas, con `pnpm exec expo install`: `expo-network` (R5), `expo-location`, `expo-task-manager` y `expo-battery` (R8)

**Storage**: la cola offline y la posición pendiente en un archivo JSON del directorio de documentos de la app (`localStorage` en web). Lo demás, caché de TanStack Query

**Testing**: jest-expo + Testing Library v14 + msw (`src/test/server.ts`) con fake timers; los módulos nativos (`expo-location`, `expo-task-manager`, `expo-battery`, `expo-network`) se reemplazan en jest por dobles en el borde. Playwright + axe sobre Expo web. Maestro en el emulador para permisos, seguimiento y modo avión (R17)

**Target Platform**: Android (dev build) como plataforma real; Expo web como aproximación para Playwright y el ui-reviewer

**Project Type**: mobile-app

**Performance Goals**: un toque para empezar el día, abrir la orden activa o avanzar un paso, con o sin red (SC-001, SC-002); la pantalla avanza al instante aunque no haya red

**Constraints**: ningún cambio de estado se pierde (SC-003); el seguimiento nunca queda corriendo después de entregar, cancelar o cerrar sesión (SC-005); precisión Balanced y menos frecuencia detenido (FR-029); fechas en `Australia/Melbourne` y dinero en AUD desde centavos; áreas táctiles ≥60 y texto ≥16; UI en inglés; solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md)

**Scale/Scope**: 5 conductores, pocas órdenes por día cada uno; 3 pantallas nuevas (detalle, orden activa, rechazo) más el marcador del POD, 2 completadas (Home y Profile), la cola de la app y el seguimiento

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio / regla                       | Cómo lo cumple el plan                                                                                                                                                                                                                                                                                                                     | Estado             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| I. Test-first                           | Cada historia arranca con sus tests desde los escenarios. En Foundational, `lifecycle`, `formatAud`, `formatTimeWindow`, `formatCountdown` y las queries tienen su test antes que su código                                                                                                                                                | OK                 |
| II. Historias independientes            | US1, US2 y US3 dependen solo de Foundational, que deja las rutas con pantallas provisorias. US4 depende de US1 y US3 (marca pendientes en sus tarjetas y encola su botón de avance). US5 depende de US2 (aceptar arranca el seguimiento) y de US4 (la posición viaja con los cambios encolados). Cada dependencia se declara en las tareas | OK                 |
| III. Spec fija                          | El plan no cambia la spec. La ruta de la orden activa dentro de la pestaña Home y el marcador del POD son detalles de implementación de FR-015 y FR-017                                                                                                                                                                                    | OK                 |
| Types (mandatory)                       | `TripStep`, `DayCard`, `OrderBadge`, `AcceptOutcome`, `AcceptAvailability`, `RejectChoice`, `QueuedPayload`, `SendResult`, `TrackingState` y `TrackingPermission` como uniones discriminadas ([data-model.md](./data-model.md))                                                                                                            | OK                 |
| Magic values (mandatory)                | `TRIP_STEPS`, `REJECT_REASONS`, `REJECT_REASON_MIN/MAX`, `ORDERS_PAGE_LIMIT`, `ETA_REFRESH_MS`, `QUEUE_RETRY_BASE_MS`, `QUEUE_RETRY_MAX_MS`, `STATIONARY_AFTER_MS`, `STATIONARY_RADIUS_M`, `TRACKING_MODES`, `TRACKING_TASK` con nombre                                                                                                    | OK                 |
| Errors (mandatory)                      | Las queries lanzan ante un no-2xx y ante una lista cortada; `AcceptOutcome` dice qué paso falló y por qué; un archivo de cola ilegible se aparta con nombre y se registra, no se pisa en silencio; un 4xx de tracking se registra                                                                                                          | OK                 |
| State & purity (mandatory)              | Ciclo, lista de hoy, tarjeta del día, disponibilidad de aceptar, validación del rechazo, clasificación de respuestas, `applyPendingChanges`, `pickLatestFix`, `trackingModeFor` y `projectRoute` son funciones puras; la cola se actualiza de forma inmutable en el store                                                                  | OK                 |
| Dependencies (mandatory)                | Cuatro nuevas, cada una con su justificación en research (R5, R8). El PR de la historia que la instala la repite en una línea                                                                                                                                                                                                              | OK                 |
| Packages (mandatory)                    | Todas con `pnpm exec expo install`                                                                                                                                                                                                                                                                                                         | OK                 |
| Native projects / dev build (mandatory) | Los permisos y el servicio en primer plano van en el config plugin de `expo-location` en `app.json` ([contracts/tracking.md](./contracts/tracking.md)); nada a mano en `android/`. Los PR de US4 y US5 avisan que hace falta un dev build nuevo                                                                                            | OK                 |
| Routing                                 | `app/` solo compone: `HomeScreen`, `OrderDetailScreen`, `ActiveOrderScreen`, `RejectOrderForm` y `PodPlaceholder` viven en `src/` ([contracts/routes.md](./contracts/routes.md))                                                                                                                                                           | OK                 |
| Styles (mandatory)                      | Colores, tamaños y fuentes de `src/theme/tokens.ts`; los estados usan `semantic` (azul en curso, verde entregada, rojo cancelada)                                                                                                                                                                                                          | OK                 |
| Driver ergonomics (mandatory)           | Botón de avance, "Accept & Start", motivos de rechazo, tarjetas de la lista, "Navigate" y "Call site contact" ≥60; todo texto ≥16 aunque el mockup dibuje etiquetas de 11 a 13 px                                                                                                                                                          | OK                 |
| Accessibility (mandatory)               | Cada botón con `accessibilityRole` y nombre; la campana y el volver con `accessibilityLabel`; "Pending sync", la tarjeta de estado y el ETA en una región viva; el estado de cada orden en texto, no solo en color                                                                                                                         | OK                 |
| Components                              | La lista de hoy usa `FlatList`. "Today's progress" y los motivos son listas cortas y fijas. Los motivos son botones propios (R15) después de mirar `@expo/ui`                                                                                                                                                                              | OK                 |
| Platform code                           | `permissions.ts` / `permissions.web.ts`, `tracking.ts` / `tracking.web.ts`, `queue-storage.ts` / `queue-storage.web.ts` por archivo, sin `Platform.OS` sueltos                                                                                                                                                                             | OK                 |
| The contract (mandatory)                | Solo los endpoints de [contracts/api-usage.md](./contracts/api-usage.md), con el cliente tipado; tipos de `schema.d.ts`                                                                                                                                                                                                                    | OK                 |
| Server state (mandatory)                | Órdenes, ETA y fatiga en Query con keys `const`. La cola guarda acciones del conductor, no datos del servidor; el estado mostrado se deriva (R6)                                                                                                                                                                                           | OK                 |
| Errors / 429 (mandatory)                | Cada pantalla con error y "Try again"; 429 en la cola es reintento, nunca descarte; 429 al aceptar dice "try again shortly"                                                                                                                                                                                                                | OK                 |
| Money and time (mandatory)              | `formatAud` en `src/format/money.ts`; ventanas, cuenta regresiva y horas en `src/format/time.ts` (R14)                                                                                                                                                                                                                                     | OK                 |
| Offline (mandatory where it applies)    | Los cambios de estado se encolan y se muestran como "Pending sync" (US4). Aceptar y rechazar no se encolan por decisión de la spec (FR-014), y lo dicen en pantalla                                                                                                                                                                        | OK                 |
| Uploads                                 | No aplica en E2                                                                                                                                                                                                                                                                                                                            | OK                 |
| Permissions (mandatory)                 | La ubicación se pide al aceptar la primera orden, después de una explicación propia; negada, la orden se acepta igual y la orden activa ofrece "Open settings" (R10)                                                                                                                                                                       | OK                 |
| Background location                     | Tolera lotes e intervalos irregulares y para al terminar la orden. No manda el lote entero: ver Complexity Tracking                                                                                                                                                                                                                        | Desvío justificado |
| Tests: jest (mandatory)                 | Consultas por rol y texto; HTTP con msw en los paths del contrato, sin mockear el cliente. Solo se reemplazan los módulos nativos en el borde                                                                                                                                                                                              | OK                 |
| Maestro (mandatory when native)         | `.maestro/order-accept.yaml`, `.maestro/offline-queue.yaml` y `.maestro/orders-run.yaml` (R17), con los mocks del dev build (R16)                                                                                                                                                                                                          | OK                 |

Re-check después de la Fase 1: sin cambios. El único desvío es de una regla
blanda y está en Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/84-ordenes-run-activo/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api-usage.md
│   ├── routes.md
│   ├── offline-queue.md         # la cola que reusan E3 y E6
│   └── tracking.md
├── checklists/requirements.md
└── tasks.md                     # /fabrica:tasks
```

### Source Code (repository root)

```text
index.js                         # importa src/tracking/location-task antes del router

app/
├── _layout.tsx                  # suma orders/[id] (stack), orders/[id]/reject (modal), orders/[id]/pod
├── orders/[id]/
│   ├── index.tsx                # compone OrderDetailScreen
│   ├── reject.tsx               # compone RejectOrderForm
│   └── pod.tsx                  # compone PodPlaceholder (E3 lo reemplaza)
└── (tabs)/
    ├── _layout.tsx              # pestaña (home); monta useTrackingSync y el drenado de la cola
    ├── (home)/
    │   ├── _layout.tsx          # Stack sin encabezado
    │   ├── index.tsx            # movido de (tabs)/index.tsx; compone HomeScreen
    │   └── active/[id].tsx      # compone ActiveOrderScreen
    └── profile.tsx              # sin cambios; ProfileScreen suma Preferences

src/
├── orders/
│   ├── types.ts                 # alias de components["schemas"]
│   ├── lifecycle.ts             # TRIP_STEPS, tripStepOf, nextStatusOf, isInProgress, isAtOrAfter
│   ├── queries.ts               # ["orders", ...]: hoy, en curso, una, ETA
│   ├── today.ts                 # buildTodayList, dayCardFor, activeOrderOf
│   ├── accept-and-start.ts      # la secuencia reanudable (R3), acceptAvailabilityOf
│   ├── reject-reasons.ts        # REJECT_REASONS, validateRejectReason
│   ├── reject-order.ts          # mutación de rechazo (US2)
│   ├── advance-order.ts         # avanzar un paso (US3; encola desde US4)
│   ├── open-links.ts            # openNavigation, callContact (Linking)
│   ├── home-screen.tsx          # HomeHeader + ComplianceBanner + DayCard + TodayOrders
│   ├── day-card.tsx
│   ├── order-card.tsx
│   ├── order-detail-screen.tsx
│   ├── route-preview.tsx        # react-native-svg + projectRoute
│   ├── stop-details.tsx         # pickup/entrega, compartido por detalle y orden activa
│   ├── reject-order-form.tsx
│   ├── active-order-screen.tsx
│   ├── trip-status-card.tsx     # estado, destino, ETA
│   ├── trip-progress.tsx        # "Today's progress"
│   ├── trip-fatigue.tsx         # sección de fatiga con lo de E4
│   ├── pending-sync-badge.tsx
│   ├── pod-placeholder.tsx
│   └── *.test.ts(x)
├── offline/
│   ├── types.ts                 # QueuedAction, QueuedPayload, SendResult, QueueNotice
│   ├── queue-store.ts           # Zustand + persist
│   ├── queue-storage.ts         # archivo con expo-file-system
│   ├── queue-storage.web.ts     # localStorage
│   ├── drain.ts                 # drainQueue, classifyResult, espera creciente
│   ├── pending.ts               # applyPendingChanges, pendingCountFor
│   ├── order-status-sender.ts   # sender de kind "order-status", con "paso repetido"
│   ├── use-queue-drain.ts       # disparadores (red, foco, temporizador)
│   └── *.test.ts(x)
├── tracking/
│   ├── fixes.ts                 # pickLatestFix, toLocationPayload, trackingModeFor
│   ├── location-task.ts         # TaskManager.defineTask
│   ├── tracking.ts              # startTracking, stopTracking, lastKnownLocation
│   ├── tracking.web.ts
│   ├── permissions.ts           # getTrackingPermission, requestTrackingPermission
│   ├── permissions.web.ts
│   ├── location-rationale.tsx   # la explicación previa al permiso
│   ├── tracking-strip.tsx       # franja "TruckConnect tracking"
│   ├── use-tracking-sync.ts
│   └── *.test.ts(x)
├── api/
│   └── network.ts               # expo-network → onlineManager
├── auth/
│   ├── end-session.ts           # llama a stopTracking
│   └── sign-out-button.tsx      # avisa los cambios pendientes
├── profile/
│   └── preferences.tsx          # fila "Background location"
├── navigation/
│   └── tab-bar.tsx              # ícono de (home)
├── format/
│   ├── money.ts                 # formatAud
│   └── time.ts                  # formatTimeWindow, formatCountdown
├── mocks/
│   └── dev-orders-handlers.ts   # órdenes, ETA y tracking para el dev build
└── test/
    ├── order-fixtures.ts
    ├── native-doubles.ts        # dobles de expo-location, task-manager, battery, network
    └── server.ts                # handlers felices de órdenes y ETA

tests/orders.spec.ts             # Home, detalle, rechazo y orden activa en los dos viewports, axe
.maestro/order-accept.yaml
.maestro/offline-queue.yaml
.maestro/orders-run.yaml
app.json                         # config plugin de expo-location
```

**Structure Decision**: una sola app Expo, como en E1, E4 y E5. Los
dominios nuevos tienen su carpeta en `src/`: `orders/` para las pantallas y la
lógica de órdenes, `offline/` para la cola compartida con E3 y E6, y
`tracking/` para lo nativo de ubicación. `src/home/` queda con
`home-header.tsx` de E5; la pantalla de Home vive en `src/orders/` porque
casi todo lo que muestra son órdenes.

## Complexity Tracking

| Violation                                                                                                                   | Why Needed                                                                                                                                                                                                                                                                   | Simpler Alternative Rejected Because                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regla blanda "Background location: send them as a batch" del perfil: E2 manda solo la posición más reciente de cada entrega | El contrato no tiene endpoint de lotes ni acepta la hora de captura (hueco 1). Mandar el lote como POSTs sucesivos guarda posiciones viejas con la hora de llegada, y el mapa de la oficina muestra el camión saltando hacia atrás. La persona lo decidió en la aclaración 1 | Mandar todas: datos falsos en el historial. Esperar al back: deja a E2 sin seguimiento. Cuando el back acepte lotes con hora, otra spec vuelve a la regla |
