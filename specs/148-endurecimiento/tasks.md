---
description: "Task list for Endurecimiento"
---

# Tasks: Endurecimiento

**Input**: Design documents from `/specs/148-endurecimiento/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: MANDATORY (constitution, principle I). Every user story has its own "Tests for User Story N" section, listed before its implementation tasks. The tests are written first and confirmed failing. In Setup and Foundational too, a task that writes logic comes after the task that writes its failing test.

**Organization**: las historias van por zona de la app (spec, aclaración del 2026-12-03). Cada una aplica las reglas comunes E-1 a E-6, A-1 a A-4, C-1 y C-2 a sus pantallas, sin tocar archivos de otra zona.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: separar lo que hoy comparten dos zonas, sin cambiar comportamiento.

- [ ] T001 Mover los `test.describe` de Fatigue (`fatigue @ ${vp.name}` y sus helpers) de `tests/ui.spec.ts` a un `tests/fatigue.spec.ts` nuevo, sin cambiar ninguna prueba ni ninguna captura: `tests/ui.spec.ts` queda solo con Sign in. Mover también sus capturas de `tests/ui.spec.ts-snapshots/` a `tests/fatigue.spec.ts-snapshots/` con el mismo nombre, y comprobar con `pnpm e2e` que no cambia ningún resultado

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: las piezas que usan todas las zonas (plan, "Orden sugerido" 1; contracts/ui-states.md; contracts/ergonomics-checks.md).

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Fallos con tipo

- [ ] T002 [P] Test de `src/api/api-failure.test.ts` con la tabla de data-model.md: `failureFromResponse` da `rejected` para 400, `forbidden` para 403, `not-found` para 404, `rate-limited` para 429 y `server` para 500, 503 y cualquier otro no-2xx; `failureFromThrown` da `offline` (sin `status`) para un `TypeError` de `fetch`; `isRetryable` es `false` para `forbidden`, `not-found` y `rejected`, y `true` para `offline`, `server` y `rate-limited`; `unwrapResponse` devuelve `data` en 2xx y lanza `ApiFailure` en no-2xx
- [ ] T003 Implementar `src/api/api-failure.ts` (`ApiFailure` con `kind: "offline" | "server" | "forbidden" | "not-found" | "rate-limited" | "rejected"`, `status: number | undefined`, `isRetryable`; `failureFromResponse`, `failureFromThrown`, `unwrapResponse`) hasta que T002 pase
- [ ] T004 Test de `src/api/query-client.test.ts`: una consulta que lanza `ApiFailure` `forbidden`, `not-found` o `rejected` no se reintenta; una `server` o `rate-limited` se reintenta hasta `MAX_RETRIES`
- [ ] T005 Cambiar el `retry` de `src/api/query-client.ts` para que mire `ApiFailure.isRetryable`, reemplazar `NotRetryableError` por `ApiFailure` `not-found` en `src/orders/queries.ts` y `src/incidents/detail-query.ts`, y borrar `src/api/not-retryable-error.ts`, hasta que T004 pase
- [ ] T006 [P] Sumar a los tests de consultas un caso por tipo de fallo (500 → rechaza con `ApiFailure` `server`; red caída con `HttpResponse.error()` de msw → `offline`; 403 → `forbidden`): `src/fatigue/queries.test.ts`, `src/notifications/queries.test.ts`, `src/profile/queries.test.ts`, `src/compliance/queries.test.ts`, los tests de `src/incidents/list-query.ts` y `src/incidents/detail-query.ts`, los de `src/orders/queries.ts` y `src/auth/use-current-account.test.ts`
- [ ] T007 Pasar todas las `queryFn` de los archivos de T006 a `unwrapResponse` (sin `throw new Error(\`GET … failed with …\`)`), hasta que T006 pase

### Textos y estado de una vista

- [ ] T008 [P] Test de `src/ui/states/messages.test.ts`: `loadErrorMessage("your hours", failure)` da "Could not load your hours." más la segunda frase de research.md R2 según `kind` ("No signal. Check your connection." para `offline`; "TruckConnect did not respond. Try again in a moment." para `server`; "Your account cannot see this. Contact the office." para `forbidden`; "Too many tries. Wait a moment, then try again." para `rate-limited`; "Something in the request was not accepted. Contact the office." para `rejected`); `not-found` usa el texto que la pantalla pasa; `RETRY_LABEL` es "Try again"
- [ ] T009 Implementar `src/ui/states/messages.ts` hasta que T008 pase
- [ ] T010 [P] Test de `src/ui/states/view-state.test.ts` con las transiciones de data-model.md: `loading` en la primera carga; `empty` con éxito sin elementos; `ready` con datos; `error` con su `ApiFailure` en la primera carga fallida; `error` `offline` cuando la consulta está en pausa (`fetchStatus: "paused"`) y sin datos; `ready` con `staleFailure` si la recarga falla con datos; `combineSections` da un solo `error` si fallan todas las secciones y deja a cada una con el suyo si no
- [ ] T011 Implementar `src/ui/states/view-state.ts` (`ViewState`, `viewStateOf`, `combineSections`) hasta que T010 pase

### Componentes de estado

- [ ] T012 [P] Tests de `src/ui/states/skeleton.test.tsx`, `src/ui/states/load-error.test.tsx` y `src/ui/states/empty-state.test.tsx` (por rol y texto): `Skeleton` tiene rol `progressbar` y la etiqueta dada; `LoadError` muestra el mensaje de `loadErrorMessage`, se anuncia con `accessibilityLiveRegion`, muestra "Try again" y llama a `onRetry` solo si `failure.isRetryable`; con `variant: "section"` no ocupa la pantalla; `EmptyState` muestra el mensaje y, si se pasa `action`, un botón con su etiqueta
- [ ] T013 Implementar `src/ui/states/skeleton.tsx`, `src/ui/states/load-error.tsx` y `src/ui/states/empty-state.tsx` con tokens de `src/theme/tokens.ts`, targets de `TOUCH_TARGET_MIN` y estado presionado, hasta que T012 pase
- [ ] T014 Mover `src/orders/pending-sync-badge.tsx` (y su test, si existe) a `src/ui/states/pending-sync-badge.tsx` sin cambiar su aspecto, y actualizar sus imports en `src/orders/order-card.tsx`, `src/orders/trip-progress.tsx`, `src/orders/active-order-screen.tsx`, `src/auth/sign-out-button.tsx` y `src/incidents/incident-row.tsx`; los tests existentes siguen pasando

### Texto con tope de 130%

- [ ] T015 [P] Tests de `src/ui/text.test.tsx` y `src/ui/font-scale.web.test.ts`: `Text` y `TextInput` pasan `maxFontSizeMultiplier` igual a `MAX_FONT_SCALE` (1.3); `Caption` lo marca como leyenda; en web, `?fontScale=1.3` multiplica `fontSize` y `lineHeight` por 1.3, `?fontScale=2` se limita a 1.3, y sin parámetro o con un valor inválido la escala es 1
- [ ] T016 Implementar `src/ui/text.tsx` (`Text`, `TextInput`, `Caption`, `MAX_FONT_SCALE = 1.3`), `src/ui/font-scale.ts` (nativo: escala 1, Android escala solo) y `src/ui/font-scale.web.ts` (lee `?fontScale=` al arrancar; `Caption` deja `data-caption` en web), hasta que T015 pase
- [ ] T017 Cambiar los imports de `Text` y `TextInput` de `react-native` a `@/ui/text` en todos los archivos de `src/` y `app/` (unos 65), y agregar a `eslint.config.js` la regla `no-restricted-imports` que los prohíbe fuera de `src/ui/text.tsx`; `pnpm lint`, `pnpm typecheck` y `pnpm test` pasan sin cambios de comportamiento

### Etiquetas de enum y chequeo de ergonomía

- [ ] T018 [P] Test de `src/format/enum-label.test.ts`: `labelFor(labels, value, fallback)` devuelve la etiqueta de un valor conocido y el `fallback` para un `string` que el mapa no tiene, sin lanzar
- [ ] T019 Implementar `src/format/enum-label.ts` hasta que T018 pase
- [ ] T020 [P] Test de `tests/ergonomics.spec.ts` sobre páginas armadas con `page.setContent`: `expectDriverErgonomics` falla con un botón de 40×40 y lo nombra en el error; falla con un texto de 14px fuera de `[data-caption]` y pasa con el mismo texto dentro; falla si `scrollWidth` supera el viewport; lista todos los incumplimientos, no solo el primero
- [ ] T021 Implementar `tests/support/ergonomics.ts` (`expectDriverErgonomics`, `openAt(page, path, { fontScale })`) según contracts/ergonomics-checks.md, mover ahí el helper `expectTargetsAtLeast60` de `tests/home.spec.ts` y usarlo desde allí, hasta que T020 pase

**Checkpoint**: Foundation ready - las cinco zonas pueden empezar en paralelo

---

## Phase 3: User Story 1 - Sign in, Home, la orden y el POD siguen las reglas comunes (Priority: P1) 🎯 MVP

**Goal**: el camino de todos los días cumple E-1 a E-6, A-1 a A-4, C-1 y C-2.

**Independent Test**: con el back simulado, cada estado de Sign in, Home, el detalle de orden, la orden en curso y los tres pasos del POD tiene su prueba en jest y su captura en los dos viewports y a 130%, con `expectDriverErgonomics` y `expectNoAxeViolations`.

### Tests for User Story 1 (MANDATORY, write first) ⚠️

- [ ] T022 [P] [US1] Tests de `src/orders/home-screen.test.tsx`: skeleton con rol `progressbar`; sin red en la primera carga, el texto común de `offline` y la carga sola al volver la red; 500 con el texto de `server` y "Try again" que vuelve a pedir; recarga fallida con órdenes ya mostradas sigue mostrándolas; día sin órdenes con la frase de vacío y "Start Day" si el día no empezó; dos toques seguidos en "Try again" hacen un solo pedido (spec US1, escenarios 1 a 4 y 6; caso borde)
- [ ] T023 [P] [US1] Tests de `src/orders/order-detail-screen.test.tsx` y `src/orders/active-order-screen.test.tsx`: 404 con el mensaje de orden que ya no es del conductor, "Back" y sin "Try again"; 500 con "Try again"; un `status` que el contrato no declara se ve con la etiqueta neutra; un cambio en la cola muestra `PendingSyncBadge` (escenarios 4, 5, 7 y 10)
- [ ] T024 [P] [US1] Test de `src/auth/sign-in-screen.test.tsx`: sin red y con 500, el mensaje usa el texto común, no uno propio (escenario 8)
- [ ] T025 [P] [US1] En `tests/home.spec.ts`, `tests/order-detail.spec.ts`, `tests/active-order.spec.ts`, `tests/pod-photo.spec.ts`, `tests/pod-signature.spec.ts`, `tests/pod-confirm.spec.ts` y `tests/ui.spec.ts` (Sign in): una captura por estado nuevo (skeleton, vacío, error `offline`, error `server`, 404) en los dos viewports, una captura a 130%, una captura con textos tres veces más largos de lo esperado (direcciones, nombres, títulos) en 360×800 (FR-008) de cada pantalla con `openAt(..., { fontScale: 1.3 })`, y `expectDriverErgonomics` más `expectNoAxeViolations` en cada estado (escenario 9)

### Implementation for User Story 1

- [ ] T026 [US1] Home con `viewStateOf` y `combineSections` sobre las consultas de hoy, la orden en curso y fatiga, `Skeleton`, `LoadError` y `EmptyState` compartidos, en `src/orders/home-screen.tsx` y `src/orders/day-card.tsx`; borrar su `Skeleton` propio
- [ ] T027 [US1] Detalle de orden y orden en curso con los estados compartidos en `src/orders/order-detail-screen.tsx`, `src/orders/active-order-screen.tsx` y `src/orders/trip-fatigue.tsx`; `src/orders/order-states.tsx` deja de tener `LoadError` y `Skeleton` propios (los reexporta o se borra)
- [ ] T028 [US1] Pasos del POD con los estados compartidos en `src/pod/pod-step-frame.tsx`, `src/pod/pod-entry.tsx` y `src/pod/confirm-screen.tsx`
- [ ] T029 [US1] Etiquetas de estado de orden con `labelFor` y fallback neutro en `src/orders/trip-status-card.tsx` y `src/orders/order-card.tsx`
- [ ] T030 [US1] Sign in con los textos comunes de E-3 en `src/auth/sign-in-screen.tsx` (el `unreachable` propio desaparece)
- [ ] T031 [US1] Corregir lo que T025 encuentre en los archivos de esta zona (`src/orders/`, `src/pod/`, `src/auth/`, `src/home/`): targets, texto esencial, contraste, estado presionado, roles y cortes a 130%, hasta que T022 a T025 pasen

**Checkpoint**: Sign in, Home, la orden y el POD cumplen las reglas comunes

---

## Phase 4: User Story 2 - Fatigue sigue las reglas comunes y su mockup (Priority: P1)

**Goal**: Fatigue cumple las reglas comunes, cada sección falla por su cuenta y la pantalla sigue el mockup 12 (FR-023).

**Independent Test**: con el back simulado, falla cada sección por separado y todas juntas; las capturas se comparan con el mockup 12 en los dos viewports y a 130%.

### Tests for User Story 2 (MANDATORY, write first) ⚠️

- [ ] T032 [P] [US2] Tests de `src/fatigue/fatigue-screen.test.tsx`: cada sección con su skeleton; si falla solo `/fatigue/week-summary`, el ring y los eventos se ven y solo la semana muestra error y "Try again"; si fallan las tres, un solo error con un solo "Try again"; día sin eventos y semana sin horas con su frase de vacío (spec US2, escenarios 1 a 4)
- [ ] T033 [P] [US2] Test de `src/fatigue/fatigue-stats.test.tsx`: las tres etiquetas van en mayúsculas como leyenda (`Caption`) y cada stat tiene una etiqueta accesible con etiqueta y valor (escenario 5)
- [ ] T034 [P] [US2] En `tests/fatigue.spec.ts`: captura de cada estado nuevo en los dos viewports (error solo de la semana, error de todas, vacío), captura a 130%, una captura con textos tres veces más largos de lo esperado (direcciones, nombres, títulos) en 360×800 (FR-008), "Next break in" en una sola línea a 360×800 (alto de la etiqueta igual a una línea), y `expectDriverErgonomics` más `expectNoAxeViolations` en cada estado (escenarios 5 y 6)

### Implementation for User Story 2

- [ ] T035 [US2] Fatigue con `viewStateOf` por sección y `combineSections` en `src/fatigue/fatigue-screen.tsx`, `src/fatigue/today-events.tsx` y `src/fatigue/week-summary.tsx`, con `Skeleton`, `LoadError` (`variant: "section"`) y `EmptyState` compartidos; borrar sus tres skeletons propios
- [ ] T036 [US2] Mockup 12 en `src/fatigue/fatigue-screen.tsx` (título centrado, sin flecha de volver) y `src/fatigue/fatigue-stats.tsx` (etiquetas con `Caption` y `textTransform: "uppercase"`, valor en `fontSize.body` o más, etiqueta accesible por stat), según research.md R9
- [ ] T037 [US2] Etiquetas de estado de fatiga con `labelFor` en `src/fatigue/hours-ring.tsx`, y corregir lo que T034 encuentre en `src/fatigue/` (targets, texto, contraste, estado presionado de `src/fatigue/fatigue-action-bar.tsx`, cortes a 130%), hasta que T032 a T034 pasen

**Checkpoint**: Fatigue cumple las reglas comunes y su mockup

---

## Phase 5: User Story 3 - Docs y Profile siguen las reglas comunes (Priority: P2)

**Goal**: Docs, el formulario de documento, el aviso de compliance y Profile cumplen las reglas comunes; el selector de tipo tiene estado presionado (FR-022).

**Independent Test**: con el back simulado, se fuerzan los estados de E-1 a E-5 en las tres pantallas y se comprueba el estado presionado del selector, con capturas en los dos viewports y a 130%.

### Tests for User Story 3 (MANDATORY, write first) ⚠️

- [ ] T038 [P] [US3] Tests de `src/compliance/compliance-screen.test.tsx`: Docs vacío con "No documents yet" y el botón para subir uno; 403 con el texto de `forbidden`, no el de señal; un `status` de documento que el contrato no declara con la etiqueta neutra (spec US3, escenarios 1, 2 y 5)
- [ ] T039 [P] [US3] Tests de `src/compliance/document-form.test.tsx`: un 429 al subir muestra el texto de `rate-limited` y el formulario conserva lo cargado; el selector de tipo muestra estado presionado (escenarios 4 y 6)
- [ ] T040 [P] [US3] Tests de `src/profile/profile-screen.test.tsx`: con la cuenta cargada y las estadísticas fallidas, se ve la cuenta y solo las estadísticas muestran su error (escenario 3)
- [ ] T041 [P] [US3] En `tests/compliance.spec.ts`, `tests/document-form.spec.ts`, `tests/profile.spec.ts` y `tests/compliance-banner.spec.ts`: captura de cada estado nuevo en los dos viewports, captura a 130%, una captura con textos tres veces más largos de lo esperado (direcciones, nombres, títulos) en 360×800 (FR-008), y `expectDriverErgonomics` más `expectNoAxeViolations` en cada estado (escenario 7)

### Implementation for User Story 3

- [ ] T042 [US3] Docs con los estados compartidos en `src/compliance/compliance-screen.tsx` y `src/compliance/vehicle-section.tsx`; borrar su `Skeleton` y su `EmptyState` propios
- [ ] T043 [US3] Estado presionado en `src/compliance/type-picker.tsx`, y el mensaje de `rate-limited` sin perder lo cargado en `src/compliance/document-form.tsx` y `src/compliance/submit-document.ts`
- [ ] T044 [US3] Etiquetas de estado de documento con `labelFor` en `src/compliance/document-card.tsx` y `src/compliance/expiry-text.ts`
- [ ] T045 [US3] Profile con `viewStateOf` por sección en `src/profile/profile-screen.tsx` y `src/profile/profile-header.tsx`, con los estados compartidos
- [ ] T046 [US3] Corregir lo que T041 encuentre en `src/compliance/` y `src/profile/` (targets, texto, contraste, roles, cortes a 130%), hasta que T038 a T041 pasen

**Checkpoint**: Docs y Profile cumplen las reglas comunes

---

## Phase 6: User Story 4 - Notifications e Incidents siguen las reglas comunes y se ven como el resto (Priority: P2)

**Goal**: las cuatro pantallas sin mockup cumplen las reglas comunes y las nueve preguntas heurísticas de `design-system.md`.

**Independent Test**: con el back simulado, se fuerzan E-1 a E-6 en las cuatro pantallas, incluido el error al cargar más; el ui-reviewer pasa las preguntas heurísticas en cada estado y viewport.

### Tests for User Story 4 (MANDATORY, write first) ⚠️

- [ ] T047 [P] [US4] Tests de `src/notifications/notifications-screen.test.tsx`: con una página cargada, si falla la siguiente la lista se queda y el error aparece al final con "Try again"; un tipo de notificación que el contrato no declara con la etiqueta neutra (spec US4, escenarios 1 y 4)
- [ ] T048 [P] [US4] Tests de `src/incidents/my-incidents-screen.test.tsx` e `src/incidents/incident-detail-screen.test.tsx`: error al cargar más con la lista intacta; vacío con "No incidents yet" y "Report incident"; un incidente en la cola con `PendingSyncBadge`; un estado o un motivo desconocidos con la etiqueta neutra (escenarios 1 a 4)
- [ ] T049 [P] [US4] En `tests/notifications.spec.ts`, `tests/my-incidents.spec.ts`, `tests/incident-detail.spec.ts` y `tests/incident-report.spec.ts`: captura de cada estado nuevo en los dos viewports (incluido el error al final de la lista, con scroll), captura a 130%, una captura con textos tres veces más largos de lo esperado (direcciones, nombres, títulos) en 360×800 (FR-008), y `expectDriverErgonomics` más `expectNoAxeViolations` en cada estado (escenario 6)

### Implementation for User Story 4

- [ ] T050 [US4] Notifications con los estados compartidos en `src/notifications/notifications-screen.tsx` (el `ActivityIndicator` queda solo para cargar más) y etiquetas con `labelFor` en `src/notifications/notification-row.tsx`
- [ ] T051 [US4] My incidents y el detalle con los estados compartidos en `src/incidents/my-incidents-screen.tsx` y `src/incidents/incident-detail-screen.tsx`; borrar su `EmptyState` propio
- [ ] T052 [US4] Etiquetas de estado y motivo con `labelFor` en `src/incidents/labels.ts`, `src/incidents/status-badge.tsx` e `src/incidents/incident-row.tsx`, y los textos de error comunes en `src/incidents/report-incident-screen.tsx`
- [ ] T053 [US4] Revisar las cuatro pantallas con las nueve preguntas heurísticas de `design-system.md` y corregir en `src/notifications/` y `src/incidents/` lo que no las cumpla (espacios de la escala, radio, una sola acción principal visible sin scroll) y lo que T049 encuentre, hasta que T047 a T049 pasen (escenario 5)

**Checkpoint**: Notifications e Incidents cumplen las reglas comunes y se ven como el resto

---

## Phase 7: User Story 5 - La auditoría del contrato queda escrita (Priority: P2)

**Goal**: el registro endpoint por endpoint y el candado contra pedidos por fuera del cliente (FR-017, FR-019 a FR-021).

**Independent Test**: lint falla con un `fetch` fuera de las excepciones; cada código documentado de cada endpoint que la app usa clasifica a un `kind` con mensaje; `docs/api-audit.md` tiene una fila por endpoint del código.

### Tests for User Story 5 (MANDATORY, write first) ⚠️

- [ ] T054 [P] [US5] Test de `src/api/contract-errors.test.ts`: lee `docs/openapi.json` y, para cada endpoint de la lista `USED_ENDPOINTS` (método y path, uno por cada llamada `api.GET`, `api.POST` o `api.PATCH` del código), cada código de error documentado salvo 401 clasifica con `failureFromResponse` a un `kind` con su mensaje común; falla si un endpoint de la lista no existe en el contrato (spec US5, escenarios 1 y 3)
- [ ] T055 [P] [US5] Test de `src/api/lint-guards.test.ts` con la API de ESLint y `eslint.config.js`: un `fetch(...)` en `src/orders/x.ts` es un error; en `src/uploads/presigned-upload.ts` y en un `*.web.ts` lector de archivos locales no lo es (escenario 2)

### Implementation for User Story 5

- [ ] T056 [US5] Agregar a `eslint.config.js` la regla `no-restricted-globals` para `fetch`, con excepción solo para `src/api/client.ts`, `src/uploads/presigned-upload.ts`, `src/uploads/pick-file.web.ts`, `src/uploads/read-file.web.ts`, `src/pod/pod-files.web.ts` e `src/incidents/incident-files.web.ts`, hasta que T055 pase
- [ ] T057 [US5] Escribir `docs/api-audit.md` con una fila por endpoint de `USED_ENDPOINTS` y las columnas de data-model.md (endpoint, lo usa, campos que lee, enums que muestra con su etiqueta neutra, errores y su mensaje, hueco), más las excepciones de `fetch` nombradas
- [ ] T058 [US5] Anotar en "Huecos del contrato" de `docs/plan-maestro.md` cada hueco nuevo que encuentre la auditoría, numerado después del 6, sin inventar campos ni endpoints (escenario 4)

**Checkpoint**: la auditoría está escrita y el candado de lint está puesto

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: lo que solo se puede hacer cuando todas las zonas terminaron.

- [ ] T059 Borrar `src/fatigue/section-error.tsx` (y `src/orders/order-states.tsx` si quedó vacío) cuando ya ningún archivo los importe; `pnpm lint` y `pnpm typecheck` pasan
- [ ] T060 Estabilizar la prueba "tells the driver the POD was not accepted while the order is still at delivery" de `tests/pod-confirm.spec.ts` (FR-024): medir con un trace dónde se van los 18 a 26 s, quitar la espera real (reloj de Playwright o drenado explícito, research.md R10) sin subir el tiempo límite ni marcarla como omitida, y correr la suite completa tres veces seguidas con las tres en verde
- [ ] T061 Recorrer `specs/148-endurecimiento/quickstart.md`: lo automático en verde y lo manual (letra de Android al máximo, TalkBack, modo avión) listado en el PR bajo **⚠ Not verified** para que lo haga una persona
- [ ] T062 Cerrar E7 en `docs/plan-maestro.md` con un traspaso a la distribución: qué quedó verificado solo en web, qué pasada manual falta en el dev build y los huecos del contrato que siguen abiertos

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup. Bloquea todas las historias. T017 (el cambio de imports de `Text` en unos 65 archivos) va en una issue propia y se mergea antes de que arranque cualquier zona.
- **US1 a US5 (Phases 3 a 7)**: dependen solo de Foundational y pueden ir en paralelo.
- **Polish (Phase 8)**: depende de todas las historias. T059 necesita que ninguna zona siga importando `SectionError` ni `order-states`; T060 cambia `tests/pod-confirm.spec.ts`, que US1 también toca; T062 toca `docs/plan-maestro.md`, que US5 también toca.

### User Story Dependencies

- **US1 (P1)**: después de Foundational. Archivos: `src/orders/`, `src/pod/`, `src/auth/sign-in-screen.tsx`, `src/home/`, y sus specs de Playwright.
- **US2 (P1)**: después de Foundational. Archivos: `src/fatigue/` y `tests/fatigue.spec.ts`.
- **US3 (P2)**: después de Foundational. Archivos: `src/compliance/`, `src/profile/` y sus specs.
- **US4 (P2)**: después de Foundational. Archivos: `src/notifications/`, `src/incidents/` y sus specs. Lleva la etiqueta `ui-review`: su revisión heurística la hace el ui-reviewer.
- **US5 (P2)**: después de Foundational. Archivos: `src/api/contract-errors.test.ts`, `src/api/lint-guards.test.ts`, `eslint.config.js`, `docs/api-audit.md` y `docs/plan-maestro.md`.

Ningún archivo aparece en dos historias. `src/orders/trip-fatigue.tsx` es de US1 aunque muestre horas; `src/compliance/compliance-banner.tsx` y `src/notifications/notification-bell.tsx` se ven en Home pero son de US3 y US4; `src/home/home-header.tsx` es de US1.

### Within Each User Story

- Los tests de la historia se escriben primero y fallan.
- Primero los estados compartidos, después las etiquetas, al final las correcciones que encuentre la medición.
- Commit en cada pieza en verde.

### Parallel Opportunities

- En Foundational, los tests marcados [P] (T002, T006, T008, T010, T012, T015, T018, T020) van en paralelo; cada implementación espera a su test.
- Con Foundational mergeada, US1 a US5 van en paralelo.
- Dentro de cada historia, sus tests [P] van en paralelo.

---

## Parallel Example: User Story 1

```bash
# Los tests de US1, juntos:
Task: "Tests de src/orders/home-screen.test.tsx (estados de Home)"
Task: "Tests de src/orders/order-detail-screen.test.tsx y active-order-screen.test.tsx"
Task: "Test de src/auth/sign-in-screen.test.tsx"
Task: "Capturas, 130%, ergonomía y axe en las specs de Playwright de la zona"
```

---

## Implementation Strategy

### MVP First

1. Setup y Foundational (con T017 en su propia issue).
2. US1: el camino de todos los días.
3. **STOP and VALIDATE**: Home, la orden y el POD en los tres tipos de error, a 130% y sin hallazgos de axe.

### Incremental Delivery

1. Foundational → la base lista, sin cambios visibles salvo el tope de letra.
2. US1 y US2 (P1) → el día de trabajo y la fatiga parejos.
3. US3, US4 y US5 (P2) → el resto de las pantallas y la auditoría.
4. Polish → la limpieza, la prueba lenta y el traspaso a la distribución.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Las capturas que cambian las acepta una persona desde el job visual; cada PR las lista copiándolas de "Capturas para revisar".
- La letra a 130% en Android y la pasada con TalkBack no las corre ningún job: van en **⚠ Not verified** de cada PR que las toque.
