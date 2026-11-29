---
description: "Tareas de la épica #84: Órdenes y run activo"
---

# Tasks: Órdenes y run activo

**Input**: documentos de diseño en `/specs/84-ordenes-run-activo/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: OBLIGATORIOS (constitución, principio I). Cada historia tiene su sección "Tests for User Story N", antes de sus tareas de implementación. Los tests se escriben primero y se confirma que fallan. En Foundational también: una tarea que escribe lógica va después de la tarea que escribe su test.

**Organization**: las tareas van agrupadas por historia, para que cada una se construya, se pruebe y se mergee en su propio PR.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: puede ir en paralelo (archivos distintos, sin dependencias)
- **[Story]**: la historia a la que pertenece (US1 a US5)

## Archivos compartidos

Varias historias necesitan la misma conexión. Para que dos historias en
paralelo no editen el mismo archivo, esa conexión vive en Setup y
Foundational:

- `package.json` y `app.json` (las cuatro dependencias nativas y el config
  plugin de `expo-location`) se tocan solo en Setup. Así hay un solo dev build
  nuevo para toda la épica.
- `app/_layout.tsx` (las rutas nuevas), el movimiento de Home a
  `app/(tabs)/(home)/`, `src/test/server.ts`, `tests/support/app.ts`,
  `src/format/*` y `src/mocks/start-dev-mocks.native.ts` se tocan solo en
  Foundational.
- Las rutas nacen en Foundational con pantallas provisorias. Cada historia
  reemplaza solo la suya: US1 `app/(tabs)/(home)/index.tsx`, US2
  `app/orders/[id]/index.tsx` y `reject.tsx`, US3
  `app/(tabs)/(home)/active/[id].tsx` y `app/orders/[id]/pod.tsx`.
- `StopDetails` y `open-links` los usan el detalle (US2) y la orden activa
  (US3): nacen en Foundational.
- Cada historia escribe sus tests de Playwright en su propio archivo
  (`tests/<historia>.spec.ts`).
- Los archivos que tocan dos historias (`order-card.tsx`,
  `active-order-screen.tsx`, `accept-and-start.ts`,
  `order-status-sender.ts`, `app/(tabs)/_layout.tsx`) quedan en historias
  secuenciales: ver "Dependencies & Execution Order".

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: las dependencias nativas y su configuración, de una sola vez.

- [ ] T001 Instalar `expo-network`, `expo-location`, `expo-task-manager` y `expo-battery` con `pnpm exec expo install expo-network expo-location expo-task-manager expo-battery`, lo que actualiza `package.json`. Anotar la justificación de una línea de cada una para el PR (research R5: saber cuándo vuelve la red; R8: seguimiento en segundo plano, la tarea con la app cerrada y el nivel de batería)
- [ ] T002 Agregar a `app.json` el config plugin de `expo-location` con los dos textos de permiso, `isAndroidBackgroundLocationEnabled: true` e `isAndroidForegroundServiceEnabled: true`, tal como dice contracts/tracking.md. Anotar para el PR que hace falta un dev build nuevo (`pnpm android`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: fixtures, dobles nativos, formateadores, el ciclo del viaje, las queries de órdenes, la red, los mocks del dev build, las rutas y las piezas de parada que comparten el detalle y la orden activa.

**⚠️ CRITICAL**: ninguna historia empieza antes de terminar esta fase

- [ ] T003 [P] Escribir fixtures tipados con `components["schemas"]` en `src/test/order-fixtures.ts`: una orden por estado (ASSIGNED, ACCEPTED, EN_ROUTE_PICKUP, AT_PICKUP, LOADING, IN_TRANSIT, AT_DELIVERY, DELIVERED, CANCELLED), una sin campos opcionales (`pickupContactPhone`, `deliveryWindowStart/End`, `estimatedDistanceKm`, `externalReference`, instrucciones en `null`), una en curso con pickup de ayer, `events` con horas, y un `EtaResponseDto`
- [ ] T004 [P] Escribir los dobles de los módulos nativos en `src/test/native-doubles.ts` (`expo-location`, `expo-task-manager`, `expo-battery`, `expo-network`), con permisos, posiciones y estado de red controlables desde cada test, y registrarlos en `jest.setup.ts`
- [ ] T005 Agregar handlers felices por defecto en `src/test/server.ts` para `GET /orders` (`items: []`, `total: 0`), `GET /orders/:id` (404) y `GET /tracking/order/:id/eta` (`null`), y respuestas por defecto con `page.route` en `tests/support/app.ts` para `/orders**` y `/tracking/**`, para que las pantallas que ahora los piden sigan pasando
- [ ] T006 [P] Escribir tests que fallan en `src/format/money.test.ts` para `formatAud(cents)` ("$336.00", "$0.00", "$1,234.50") y sumar a `src/format/time.test.ts` `formatTimeWindow(start, end)` ("9:00–10:00 AM", y con AM y PM distintos "11:30 AM–1:00 PM"), `formatCountdown(minutes)` ("18 min", "1h 5m") y `formatMelbourneLongDate(now)` ("Monday, 16 May"), con el cambio de horario de Melbourne
- [ ] T007 Implementar `src/format/money.ts` (un `Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" })` compartido) y los formateadores nuevos en `src/format/time.ts` hasta que T006 pase (research R14)
- [ ] T008 [P] Escribir tests que fallan en `src/orders/lifecycle.test.ts`: `tripStepOf` para cada fila de la tabla de data-model.md (texto del estado, texto del botón, parada), `nextStatusOf` (EN_ROUTE_PICKUP → AT_PICKUP → LOADING → IN_TRANSIT → AT_DELIVERY, ACCEPTED → EN_ROUTE_PICKUP, AT_DELIVERY → POD), `isInProgress` (ACCEPTED a AT_DELIVERY) e `isAtOrAfter`
- [ ] T009 Implementar `src/orders/types.ts` (alias de `components["schemas"]`: `Order`, `OrderStatus`, `OrderEvent`, `Eta`, `LocationPayload`) y `src/orders/lifecycle.ts` (`TRIP_STEPS`, `TripStatus`, `TripStep`) hasta que T008 pase (research R2)
- [ ] T010 [P] Escribir tests que fallan con msw en `src/orders/queries.test.ts`: "hoy" manda `from` y `to` del día de Melbourne, `sort=pickupWindowStart`, `page=1` y `limit=100`; "en curso" manda `status=in_progress`; una orden por id; el ETA devuelve `null` cuando el back responde `null`; un no-2xx lanza; `total > limit` lanza un error con nombre
- [ ] T011 Implementar `src/orders/queries.ts` (`ORDERS_KEY = ["orders"]`, `["orders", "today"]`, `["orders", "in-progress"]`, `["orders", id]`, `["orders", id, "eta"]`, `ORDERS_PAGE_LIMIT = 100`, `ETA_REFRESH_MS = 60_000`, fetchers y hooks) hasta que T010 pase (research R1, R13)
- [ ] T012 [P] Escribir tests que fallan en `src/api/network.test.ts`: con el doble de `expo-network`, `connectNetworkState()` pone `onlineManager` en offline y online según el estado, y devuelve la función que desconecta
- [ ] T013 Implementar `src/api/network.ts` y conectarlo en `app/_layout.tsx` junto a `connectAppFocus` hasta que T012 pase (research R5)
- [ ] T014 [P] Escribir tests que fallan en `src/orders/open-links.test.ts` (`openNavigation` abre `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`, `callContact` abre `tel:<phone>`, con `Linking` simulado) y en `src/orders/stop-details.test.tsx` (pickup y entrega con ventana de Melbourne, dirección, suburbio y código postal, contacto, instrucciones, "Tail-lift required"; cada fila opcional ausente no se dibuja, nunca "null")
- [ ] T015 Implementar `src/orders/open-links.ts` y `src/orders/stop-details.tsx` (tokens del tema, texto ≥16, botones ≥60 con `accessibilityRole="button"`) hasta que T014 pase (research R11)
- [ ] T016 [P] Escribir tests que fallan en `src/mocks/dev-orders-handlers.test.ts`: con estado en memoria, `GET /orders` filtra por fecha y por `in_progress`, `accept` pasa ASSIGNED a ACCEPTED, `status` avanza un paso y responde 400 si el paso no corresponde, `reject` exige `reason` de 3 a 500, ETA y `POST /tracking/location` responden
- [ ] T017 Implementar `src/mocks/dev-orders-handlers.ts` (handlers planos, con tres órdenes para hoy del conductor de prueba) y sumarlos en `src/mocks/start-dev-mocks.native.ts` hasta que T016 pase (research R16)
- [ ] T018 Mover Home a `app/(tabs)/(home)/index.tsx` con `app/(tabs)/(home)/_layout.tsx` (Stack sin encabezado); renombrar la pestaña a `(home)` en `app/(tabs)/_layout.tsx` y en `TAB_ICONS` de `src/navigation/tab-bar.tsx` con el título "Home"; crear pantallas provisorias con `TitleScreen` en `app/(tabs)/(home)/active/[id].tsx`, `app/orders/[id]/index.tsx`, `app/orders/[id]/reject.tsx` y `app/orders/[id]/pod.tsx`; declarar `orders/[id]/index`, `orders/[id]/reject` (modal) y `orders/[id]/pod` dentro del `Stack.Protected` de `app/_layout.tsx` (contracts/routes.md). Los tests existentes de navegación y de la barra siguen pasando sin cambios de comportamiento

**Checkpoint**: `pnpm test`, `pnpm lint`, `pnpm typecheck` y `pnpm e2e` en verde. Las historias pueden empezar.

---

## Phase 3: User Story 1 - Ver mi día y empezarlo desde Home (Priority: P1) 🎯 MVP

**Goal**: Home muestra "Your day", "Start Day" y la lista de órdenes de hoy, y lleva al detalle o a la orden activa.

**Independent Test**: con msw devolviendo órdenes de hoy en distintos estados, Home muestra la tarjeta del día y la lista con "Next up"; "Start Day" registra el inicio de jornada y la tarjeta cambia.

**Depends on**: Foundational.

### Tests for User Story 1 (MANDATORY, write first) ⚠️

- [ ] T019 [P] [US1] Escribir tests de tabla que fallan en `src/orders/today.test.ts`: `buildTodayList` une hoy y en curso sin repetir ids, ordena por `pickupWindowStart`, pone "Next up" en la primera que no está entregada, cancelada ni en curso, "Scheduled" al resto, `delivered` y `cancelled`, e incluye la orden en curso con pickup de ayer; `dayCardFor` da `ready` con `off_duty` (cantidad y primer pickup, y también con la lista vacía: `orderCount: 0`, `firstPickup: null`), `in-progress`, `next` y `done`; `activeOrderOf` elige la en curso más antigua
- [ ] T020 [P] [US1] Escribir tests que fallan en `src/orders/home-screen.test.tsx` por rol y texto, uno por escenario de US1: fecha "Monday, 16 May", "Ready to start", "3 orders today", "First pickup at 9:00 AM in Laverton North"; tarjetas con número, hora, suburbios, direcciones, "6 pallets", "2,400 kg" y etiqueta; "Start Day" manda `POST /fatigue/start-day`, muestra espera y la tarjeta cambia; error de "Start Day" con reintento y el día sin empezar; tarjeta en curso y próxima con su botón; sin órdenes y sin empezar el día, "No orders today" con "Start Day" y el estado vacío de la lista; sin órdenes con el día empezado, sin "Start Day"; esqueleto; error con "Try again"; tocar una tarjeta navega a `/orders/<id>` o `/active/<id>`; `HomeHeader` y `ComplianceBanner` siguen
- [ ] T021 [P] [US1] Escribir `tests/home.spec.ts` (Playwright + axe, los dos viewports): Home "ready to start", sin órdenes con "Start Day", día empezado con orden en curso, vacío y error, con `page.route`; axe sin violaciones y targets ≥60

### Implementation for User Story 1

- [ ] T022 [US1] Implementar `src/orders/today.ts` (`TodayOrder`, `OrderBadge`, `DayCard`, `buildTodayList`, `dayCardFor`, `activeOrderOf`) hasta que T019 pase
- [ ] T023 [P] [US1] Implementar `src/orders/order-card.tsx`: número, hora, paradas con el punto verde y rojo del mockup 10, pallets, peso, etiqueta con texto y color `semantic`, "View →"; toda la tarjeta es un botón ≥60 con nombre legible
- [ ] T024 [P] [US1] Implementar `src/orders/day-card.tsx` con sus formas `ready` (gradiente verde del mockup, "No orders today" cuando `orderCount` es 0, "Start Day" con `useFatigueAction("start-day")` de E4, espera y error), `in-progress`, `next` y `done`; el cambio de estado en una región viva
- [ ] T025 [US1] Implementar `src/orders/home-screen.tsx` (`HomeHeader`, `ComplianceBanner`, `DayCard`, "Today's orders" en `FlatList` con tirar para refrescar, esqueleto, vacío y error con "Try again") y componerlo en `app/(tabs)/(home)/index.tsx` hasta que T020 y T021 pasen

**Checkpoint**: US1 funciona y se prueba sola. Cambia la baseline visual de `home`: decirlo en el PR.

---

## Phase 4: User Story 2 - Revisar una orden asignada y aceptarla o rechazarla (Priority: P1)

**Goal**: el detalle del mockup 11 con "Accept & Start" (que empieza el día si hace falta) y "Reject order" con motivos.

**Independent Test**: con msw, el detalle muestra la orden; "Accept & Start" manda start-day (si hace falta), accept y status EN_ROUTE_PICKUP y abre `/active/<id>`; el rechazo exige un motivo y vuelve a Home; bloqueado, el botón muestra los motivos.

**Depends on**: Foundational. La orden activa a la que llega es la pantalla provisoria hasta que US3 se mergee.

### Tests for User Story 2 (MANDATORY, write first) ⚠️

- [ ] T026 [P] [US2] Escribir tests que fallan en `src/orders/accept-and-start.test.ts`, `src/orders/reject-reasons.test.ts` y `src/orders/route-preview.test.ts`: `acceptAndStart` con día empezado (accept y status), con `off_duty` (start-day, accept, status, en ese orden), falla en cada paso y el reintento sigue desde el que falló sin repetir los anteriores, sin red no llama a nada y devuelve `offline`, 429 devuelve `rate-limited`; `acceptAvailabilityOf` da `available` (con `startsDay`), `busy` con otra orden en curso, `blocked` con motivos, `checking` y `check-failed`; `validateRejectReason` acepta cada motivo de `REJECT_REASONS`, y "Other" recortado con 2 (inválido), 3, 500 y 501 (inválido) caracteres; `projectRoute` pone pickup y entrega dentro de la caja con margen, también con coordenadas iguales o alineadas
- [ ] T027 [P] [US2] Escribir tests que fallan en `src/orders/order-detail-screen.test.tsx`, uno por escenario de US2 (1 a 12, 16 y 18): "Assigned order" y número, "Pickup in 18 min" con reloj fijo, "Pickup window open" y "closed at", vista previa con "42.8 km", todas las secciones y "Your earnings" "$336.00", "Navigate →" y teléfono, "Accept & Start" con y sin día empezado ("Starts your day"), deshabilitado con "Finish your current order first", con los motivos de `describeBlockReason` y mientras comprueba, error al aceptar con la orden intacta, redirección de una orden en curso a `/active/<id>`, y cancelada o 404 con "This order is no longer assigned to you"
- [ ] T028 [P] [US2] Escribir tests que fallan en `src/orders/reject-order-form.test.tsx` (escenarios 13 a 16: los cuatro motivos y "Other", no confirma sin elegir, "Other" con el contador de 3 a 500, manda `{ reason }` con el texto, vuelve a Home, error con reintento) y en `src/tracking/permissions.test.ts` + `src/tracking/location-rationale.test.tsx` (escenario 17: con permiso `undetermined`, "Accept & Start" muestra primero la explicación; "Continue" pide primer plano y después segundo plano; negado, la aceptación sigue)
- [ ] T029 [P] [US2] Escribir `tests/order-detail.spec.ts` (Playwright + axe, los dos viewports): detalle disponible, bloqueado con motivos, con otra orden en curso y el modal de rechazo con "Other"

### Implementation for User Story 2

- [ ] T030 [US2] Implementar `src/orders/accept-and-start.ts` (`AcceptStep`, `AcceptOutcome`, `AcceptAvailability`, `acceptAndStart`, `acceptAvailabilityOf`) y `src/orders/reject-reasons.ts` (`REJECT_REASONS`, `REJECT_REASON_MIN = 3`, `REJECT_REASON_MAX = 500`, `validateRejectReason`) hasta que T026 pase (research R3, R15)
- [ ] T031 [P] [US2] Implementar `src/tracking/permissions.ts`, `src/tracking/permissions.web.ts` (responde `"unavailable"`) y `src/tracking/location-rationale.tsx` hasta que la parte de permisos de T028 pase (research R10)
- [ ] T032 [P] [US2] Implementar `src/orders/route-preview.tsx` (grilla, línea y marcadores del mockup 11 con `react-native-svg`, `projectRoute` puro, "Total distance" solo con `estimatedDistanceKm`) hasta que la parte de `projectRoute` de T026 pase (research R12)
- [ ] T033 [US2] Implementar `src/orders/order-detail-screen.tsx` (aviso de pickup con `useNow`, `RoutePreview`, `StopDetails`, carga, tail-lift, cliente con `externalReference`, "Your earnings" con `formatAud`, barra fija con "Accept & Start" y "Reject order", explicación de permiso antes del primer aceptar, redirecciones) y componerlo en `app/orders/[id]/index.tsx` hasta que T027 pase
- [ ] T034 [US2] Implementar `src/orders/reject-order.ts` (mutación de `POST /orders/{id}/reject` que invalida `["orders"]`) y `src/orders/reject-order-form.tsx` (motivos como botones ≥60, "Other" con campo y contador, confirmar), componerlo en `app/orders/[id]/reject.tsx` y volver con `router.dismissTo("/")` hasta que T028 y T029 pasen
- [ ] T035 [US2] Escribir `.maestro/order-accept.yaml`: primera aserción "Assigned order", "Accept & Start", la explicación, el diálogo de permiso del sistema y la llegada a la orden activa, con los mocks del dev build. El PR dice que una persona tiene que correr `pnpm e2e:android` (research R17)

**Checkpoint**: US2 funciona y se prueba sola.

---

## Phase 5: User Story 3 - Avanzar la orden activa paso a paso (Priority: P1)

**Goal**: la orden activa del mockup 03, con el botón de siguiente paso hasta "Complete delivery".

**Independent Test**: con msw y una orden en EN_ROUTE_PICKUP, cada toque manda el siguiente estado y la pantalla avanza hasta AT_DELIVERY, donde "Complete delivery" lleva al POD.

**Depends on**: Foundational.

### Tests for User Story 3 (MANDATORY, write first) ⚠️

- [ ] T036 [P] [US3] Escribir tests que fallan en `src/orders/advance-order.test.ts`: `useAdvanceOrder` manda `POST /orders/{id}/status` con `nextStatusOf(status)`, un segundo toque durante el envío no manda otro, invalida `["orders"]` al terminar, y un 400 con la orden cancelada devuelve un resultado que la pantalla puede mostrar
- [ ] T037 [P] [US3] Escribir tests que fallan en `src/orders/active-order-screen.test.tsx`, uno por escenario de US3 (1 a 13): "Active order" y número; estado, destino y botón por cada estado; parada "Pick up at" con "Navigate to pickup" hasta LOADING y "Drop off at" con "Navigate to delivery" desde IN_TRANSIT; nota de instrucciones y tail-lift; "Call site contact" con y sin teléfono; ETA con minutos, km y hora, y sin ETA; "Today's progress" con las horas de Melbourne y el paso actual; la sección de fatiga de E4; "Complete delivery" navega a `/orders/<id>/pod`; rechazo del back con orden cancelada avisa y vuelve a Home; esqueleto y error con "Try again"
- [ ] T038 [P] [US3] Escribir `tests/active-order.spec.ts` (Playwright + axe, los dos viewports): EN_ROUTE_PICKUP, IN_TRANSIT con ETA y AT_DELIVERY con "Complete delivery"

### Implementation for User Story 3

- [ ] T039 [US3] Implementar `src/orders/advance-order.ts` hasta que T036 pase
- [ ] T040 [P] [US3] Implementar `src/orders/trip-status-card.tsx` (tarjeta azul con estado, destino y ETA, minutos y km en una región viva) y `src/orders/trip-progress.tsx` ("Today's progress" desde `events` y `TRIP_STEPS`, con el paso actual y los que faltan)
- [ ] T041 [P] [US3] Implementar `src/orders/trip-fatigue.tsx` con `useFatigueStatus`, el semáforo de `fatigue-tone` y `nextBreakFor` de E4, sin cálculos nuevos
- [ ] T042 [US3] Implementar `src/orders/active-order-screen.tsx` (encabezado, `TripStatusCard`, botón verde de siguiente paso ≥60 con `useAdvanceOrder`, "Navigate to ...", `StopDetails`, "Call site contact", `TripProgress`, `TripFatigue`, redirección de una orden ASSIGNED al detalle) y componerlo en `app/(tabs)/(home)/active/[id].tsx` hasta que T037 y T038 pasen
- [ ] T043 [US3] Implementar `src/orders/pod-placeholder.tsx` ("Proof of delivery", con el número de orden y un texto de que llega en una próxima versión) y componerlo en `app/orders/[id]/pod.tsx` (FR-017)

**Checkpoint**: US3 funciona y se prueba sola.

---

## Phase 6: User Story 4 - Seguir avanzando la orden sin señal (Priority: P2)

**Goal**: la cola offline de la app; los cambios de estado se encolan, se ven como "Pending sync" y se mandan en orden al volver la red.

**Independent Test**: con la red cortada (msw con error de red y `onlineManager` offline), avanzar deja el cambio en la cola y la pantalla avanza; al volver la red, la cola manda los cambios en orden y queda vacía.

**Depends on**: US1 (marca las tarjetas de `order-card.tsx`) y US3 (encola el botón de `advance-order.ts` y marca `active-order-screen.tsx`).

### Tests for User Story 4 (MANDATORY, write first) ⚠️

- [ ] T044 [P] [US4] Escribir tests que fallan en `src/offline/pending.test.ts` y `src/offline/drain.test.ts`: `applyPendingChanges` aplica el último cambio de la orden y marca `hasPendingSync`; `pendingCountFor` cuenta solo los del conductor; `classifyResult` (2xx `done`; sin red, 5xx, 429 y 401 `retry`; otro 4xx `rejected`); `drainQueue` manda de a uno, en orden de `createdAt`, nunca uno con otro anterior de la misma orden pendiente, solo los del conductor de la sesión, un segundo disparo no arranca otro drenado, y la espera crece con `QUEUE_RETRY_BASE_MS` hasta `QUEUE_RETRY_MAX_MS` con fake timers, sin descartar nunca por intentos
- [ ] T045 [P] [US4] Escribir tests que fallan en `src/offline/queue-store.test.ts` (persistir y volver a leer con un almacenamiento de prueba, un archivo ilegible se aparta con nombre y se registra) y en `src/offline/order-status-sender.test.ts` con msw (2xx `done`; 400 con el estado real igual o posterior es `done` sin aviso; 400 con la orden cancelada saca ese cambio y los siguientes de la orden y agrega un `QueueNotice`)
- [ ] T046 [P] [US4] Sumar tests que fallan para los escenarios 1 a 9 de US4 en `src/orders/active-order-screen.test.tsx` (sin red avanza al instante con "Pending sync" y la cantidad; al volver la red desaparece; aviso tras un rechazo; en AT_DELIVERY sin red "Complete delivery" sigue; "Today's progress" muestra la hora local del toque en el paso pendiente y, al sincronizar, la hora del evento del back), en `src/orders/home-screen.test.tsx` (la tarjeta con el estado local y "Pending sync") y en `src/auth/sign-out-button.test.tsx` (el diálogo dice cuántos cambios no se sincronizaron)
- [ ] T047 [P] [US4] Escribir `tests/offline.spec.ts` (Playwright + axe): con `page.route` abortando `POST /orders/*/status`, la orden activa muestra "Pending sync"

### Implementation for User Story 4

- [ ] T048 [US4] Implementar `src/offline/types.ts`, `src/offline/queue-storage.ts` (archivo `offline-queue.json` con `expo-file-system`), `src/offline/queue-storage.web.ts` (`localStorage`) y `src/offline/queue-store.ts` (Zustand + `persist`, `enqueue`, actualizaciones inmutables) hasta que la parte de store de T045 pase (research R6, contracts/offline-queue.md)
- [ ] T049 [US4] Implementar `src/offline/pending.ts` y `src/offline/drain.ts` (`drainQueue`, `classifyResult`, `QUEUE_RETRY_BASE_MS = 5_000`, `QUEUE_RETRY_MAX_MS = 120_000`) hasta que T044 pase
- [ ] T050 [US4] Implementar `src/offline/order-status-sender.ts` y `src/offline/use-queue-drain.ts` (disparadores: encolar, `onlineManager` online, `AppState` activo, temporizador, inicio de sesión del mismo conductor) y montar el hook en `app/(tabs)/_layout.tsx` hasta que T045 pase
- [ ] T051 [US4] Cambiar `src/orders/advance-order.ts` para que encole un `order-status` con el `driverId` de `useCurrentAccount` en vez de llamar al back; sumar `src/orders/pending-sync-badge.tsx` y usarlo en `src/orders/active-order-screen.tsx` (con los avisos de `useQueueNotices`) y en `src/orders/order-card.tsx` con `applyPendingChanges`; cambiar `src/orders/trip-progress.tsx` para que los `pendingSteps` muestren `tappedAt` con la marca de pendiente (FR-023a); todo hasta que la parte de pantallas de T046 y T047 pase
- [ ] T052 [US4] Cambiar `src/auth/sign-out-button.tsx` para que el diálogo de confirmación diga "N changes haven't synced yet" cuando hay pendientes del conductor (research R7) hasta que T046 pase entero
- [ ] T053 [US4] Escribir `.maestro/offline-queue.yaml`: primera aserción "Active order", `setAirplaneMode: enabled`, avanzar un paso, "Pending sync", `setAirplaneMode: disabled` y el aviso desaparece. El PR dice que una persona tiene que correr `pnpm e2e:android` (research R17)

**Checkpoint**: US4 funciona y se prueba sola. El contrato de la cola queda listo para E3 y E6.

---

## Phase 7: User Story 5 - Compartir la ubicación mientras la orden está en curso (Priority: P2)

**Goal**: el seguimiento en segundo plano, con la posición más reciente de cada entrega, la franja del mockup 03 y la fila "Background location" del perfil.

**Independent Test**: con los dobles nativos, aceptar arranca el seguimiento; de un lote llega solo la posición más reciente al back simulado; sin red se guarda una y se manda al volver; entregar, cancelar o cerrar sesión detiene el seguimiento.

**Depends on**: US2 (aceptar arranca el seguimiento en `accept-and-start.ts`) y US4 (la posición viaja en `order-status-sender.ts`, y `app/(tabs)/_layout.tsx` ya monta el drenado).

### Tests for User Story 5 (MANDATORY, write first) ⚠️

- [ ] T054 [P] [US5] Escribir tests de tabla que fallan en `src/tracking/fixes.test.ts`: `pickLatestFix` (lote desordenado, uno solo, vacío da `null`), `toLocationPayload` (sin campos `null`, `heading` entre 0 y 360, `speed` ≥0, batería de 0 a 1 pasada a 0 a 100, sin batería no va), `trackingModeFor` (detenido 4:59 sigue `moving`, 5:00 pasa a `stationary`, una posición fuera de `STATIONARY_RADIUS_M` vuelve a `moving`)
- [ ] T055 [P] [US5] Escribir tests que fallan en `src/tracking/location-task.test.ts` y `src/tracking/tracking.test.ts` con msw y los dobles: un lote manda un solo `POST /tracking/location` con la más reciente; sin red guarda una pendiente y la siguiente la reemplaza; al volver la red manda la pendiente; un 4xx se registra y no se reintenta; `startTracking` usa `Balanced`, el servicio en primer plano "TruckConnect tracking" y "Order <número>"; cambiar de modo reinicia las actualizaciones; `stopTracking` para y borra la pendiente; `lastKnownLocation` devuelve la última
- [ ] T056 [P] [US5] Escribir tests que fallan en `src/tracking/use-tracking-sync.test.tsx` (arranca con orden en curso y permiso, para cuando la orden pasa a DELIVERED o CANCELLED, se reanuda al reabrir), en `src/auth/end-session.test.ts` (cerrar sesión para el seguimiento) y en `src/offline/order-status-sender.test.ts` (el cambio lleva `location` con la última posición si existe, FR-019)
- [ ] T057 [P] [US5] Sumar tests que fallan en `src/orders/active-order-screen.test.tsx` (la franja "TruckConnect tracking" con el número cuando corre; con permiso negado, "Location isn't being shared" y "Open settings") y en `src/profile/profile-screen.test.tsx` (Preferences con "Background location" "On" y "Off"; tocarla abre los ajustes; al volver la app al frente muestra el estado nuevo), y la captura de Profile con Preferences en `tests/profile.spec.ts`

### Implementation for User Story 5

- [ ] T058 [US5] Implementar `src/tracking/fixes.ts` (`Fix`, `TrackingMode`, `TRACKING_MODES`, `STATIONARY_AFTER_MS = 300_000`, `STATIONARY_RADIUS_M = 50`) hasta que T054 pase (research R8)
- [ ] T059 [US5] Implementar `src/tracking/location-task.ts` (`TRACKING_TASK`, `TaskManager.defineTask`), `src/tracking/tracking.ts` y `src/tracking/tracking.web.ts` (no hace nada), e importar la tarea desde `index.js` antes del router, hasta que T055 pase (contracts/tracking.md)
- [ ] T060 [US5] Implementar `src/tracking/use-tracking-sync.ts` y montarlo en `app/(tabs)/_layout.tsx`; llamar a `startTracking` en `src/orders/accept-and-start.ts` cuando la orden queda en EN_ROUTE_PICKUP; llamar a `stopTracking` en `src/auth/end-session.ts` antes de borrar la sesión; sumar `lastKnownLocation()` en `src/offline/order-status-sender.ts`; todo hasta que T056 pase (research R9)
- [ ] T061 [US5] Implementar `src/tracking/tracking-strip.tsx` (franja azul con "TruckConnect tracking" y "Order <número>") y el aviso de permiso negado con `Linking.openSettings()`, y usarlos en `src/orders/active-order-screen.tsx` hasta que la parte de la orden activa de T057 pase
- [ ] T062 [US5] Implementar `src/profile/preferences.tsx` (sección "Preferences" con la fila "Background location", "On" u "Off" desde `getTrackingPermission`, relectura con `AppState`, abre `Linking.openSettings()`) y sumarla en `src/profile/profile-screen.tsx` hasta que T057 pase entero (research R10, FR-032)
- [ ] T063 [US5] Escribir `.maestro/orders-run.yaml`: primera aserción "Your day", "Start Day", abrir la primera orden, aceptar, la notificación y la franja "TruckConnect tracking", y avanzar hasta "Complete delivery". El PR dice que una persona tiene que correr `pnpm e2e:android` y que hace falta un dev build nuevo (research R17)

**Checkpoint**: todas las historias funcionan y se prueban solas.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T064 Recorrer [quickstart.md](./quickstart.md) completo y correr `pnpm test`, `pnpm lint`, `pnpm typecheck` y `pnpm e2e`; anotar en el PR las capturas que cambian (`home` en `tests/ui.spec.ts`, las de `tests/profile.spec.ts`) y por qué
- [ ] T065 [P] Revisar que `docs/plan-maestro.md` siga diciendo la verdad sobre E2 (la cola nace en `src/offline/`, el hueco 1 resuelto) y que la sección "Traspaso" mencione el contrato de la cola para E3 y E6, sin editar nada bajo `specs/`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: ninguna.
- **Foundational (Phase 2)**: después de Setup. Bloquea todas las historias.
- **US1 (Phase 3)**, **US2 (Phase 4)** y **US3 (Phase 5)**: después de Foundational, en paralelo entre ellas.
- **US4 (Phase 6)**: después de US1 y US3.
- **US5 (Phase 7)**: después de US2 y US4.
- **Polish (Phase 8)**: después de todas las historias.

### Within Each User Story

- Tests primero, confirmados en rojo.
- Funciones puras antes de los componentes que las usan; componentes antes de la pantalla; la ruta al final.
- Commit de cada paso en verde.

### Files more than one story touches

- `src/orders/order-card.tsx`: lo crea US1 y US4 le suma la marca de pendiente. US4 espera a US1.
- `src/orders/advance-order.ts` y `src/orders/active-order-screen.tsx` (y su test): los crea US3; US4 encola y marca pendientes; US5 suma la franja y el aviso de permiso. US3 → US4 → US5.
- `src/orders/trip-progress.tsx`: lo crea US3 y US4 le suma la hora de los pasos pendientes. US4 espera a US3.
- `src/orders/home-screen.test.tsx`: lo crea US1 y US4 le suma un escenario. US4 espera a US1.
- `src/orders/accept-and-start.ts`: lo crea US2 y US5 arranca el seguimiento. US5 espera a US2.
- `src/offline/order-status-sender.ts` (y su test) y `app/(tabs)/_layout.tsx`: US4 y después US5.
- `src/auth/sign-out-button.tsx` (US4) y `src/auth/end-session.ts` (US5) son archivos distintos.
- `src/tracking/permissions.ts` lo crea US2; US5 solo lo importa.

Ningún par de historias en paralelo (US1, US2, US3) comparte un archivo.

### Parallel Opportunities

- En Foundational: T003, T004, T006, T008, T010, T012, T014 y T016 (tests y fixtures en archivos distintos).
- Después de Foundational: US1, US2 y US3 a la vez.
- Dentro de cada historia, cada tarea marcada [P].

## Parallel Example: User Story 2

```text
T026 accept-and-start.test.ts + reject-reasons.test.ts
T027 order-detail-screen.test.tsx
T028 reject-order-form.test.tsx + permissions.test.ts
T029 tests/order-detail.spec.ts
después T030, luego T031 y T032 juntas, y T033, T034, T035.
```

## Implementation Strategy

### MVP First

1. Setup y Foundational.
2. US1, US2 y US3: el conductor ve su día, acepta una orden y la lleva hasta la entrega con red. Es el flujo completo de un día con señal.

### Incremental Delivery

US4 hace que el flujo resista los docks sin señal. US5 suma el seguimiento para la oficina y cierra la épica. Cada historia cambia baselines visuales (`home` con US1 y US4, `profile` con US5); la persona las acepta desde el job visual de cada PR. US2, US4 y US5 tocan algo nativo: sus PR piden que una persona corra `pnpm e2e:android`, y el primero que se mergee después de Setup pide un dev build nuevo.
