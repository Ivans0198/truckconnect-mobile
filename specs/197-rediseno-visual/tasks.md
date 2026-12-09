---
description: "Task list for the visual redesign (epic #197)"
---

# Tasks: Rediseño visual

**Input**: Design documents from `/specs/197-rediseno-visual/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/theme-tokens.md, quickstart.md

**Tests**: Obligatorios (principio I de la constitución). En cada historia, los
tests van antes que la implementación y se confirman en rojo. Los tests de hoy
que buscan textos y roles no se editan: son la prueba de que el contenido no
cambió (SC-002). Si uno falla, el cambio de estilo cambió contenido y hay que
corregir el código, no el test.

**Organization**: una fase por historia; cada historia cambia solo los
archivos de su pantalla.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1 a US5)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: traer el boceto al repo como referencia de la revisión visual.

- [ ] T001 [P] Copiar `10_driver_home`, `12_driver_fatigue`, `13_driver_compliance` y `14_driver_profile` (HTML y PNG) de `../truckconnect-mobile-ref/rediseno-2026-12-09/` sobre los mismos nombres en `docs/mockups/`
- [ ] T002 [P] Escribir `docs/mockups/10_driver_home.notes.md`, `docs/mockups/12_driver_fatigue.notes.md`, `docs/mockups/13_driver_compliance.notes.md` y `docs/mockups/14_driver_profile.notes.md`, cada una con la tabla de su pantalla de la sección "Elementos del boceto contra la app de hoy" de `specs/197-rediseno-visual/spec.md` y la lista de lo que la app conserva y el boceto no dibuja

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: la paleta nueva en roles, ningún color crudo fuera de `src/theme/`
y los componentes compartidos con la forma nueva. Al terminar esta fase toda
la app ya está en verde, y las pantallas fuera del boceto quedan listas.

**⚠️ CRITICAL**: ninguna historia empieza antes de que esta fase esté en `main`.

### Tests for Foundational

- [ ] T003 [P] Escribir `src/theme/tokens.test.ts`: cada par de la tabla de contraste de `specs/197-rediseno-visual/data-model.md` pasa 4.5:1; ningún valor exportado es uno de los azules de acento anteriores listados en `specs/197-rediseno-visual/contracts/theme-tokens.md`; `colors.primary` es `#0F5C42`; existen `colors.primaryTint`, `colors.surfaceMuted`, `semantic.warning.backgroundSoft`, `semantic.warning.action`, `radius.chip`, `radius.card`, `radius.hero` y `shadow.card`. Confirmar que falla
- [ ] T004 [P] Escribir `src/theme/palette-lint.test.ts`, con el patrón de `src/ui/text-lint.test.ts`: la regla falla si un archivo de `src/` o `app/` fuera de `src/theme/` lee `palette.algo`, y lo permite en `src/theme/tokens.ts` y en sus tests. Confirmar que falla

### Implementation for Foundational

- [ ] T005 Reescribir la paleta y los roles en `src/theme/tokens.ts` según `specs/197-rediseno-visual/data-model.md` y `contracts/theme-tokens.md`: paleta del boceto, `colors` y `semantic` con valores nuevos y campos nuevos, `brandGradient` verde, `cameraColors` sin azul, `radius.chip`/`card`/`hero` y `shadow.card` (T003 en verde)
- [ ] T006 Agregar a `eslint.config.js` la regla `no-restricted-syntax` sobre `palette.` fuera de `src/theme/` (T004 en verde)
- [ ] T007 [P] Migrar a roles los archivos de pantallas fuera del boceto que leen `palette.*`: `src/tracking/tracking-strip.tsx`, `src/notifications/notification-row.tsx`, `src/notifications/notification-bell.tsx`, `src/orders/order-detail-sections.tsx`, `src/orders/trip-status-card.tsx`, `src/orders/active-stop-card.tsx`, `src/orders/accept-bar.tsx`, `src/orders/trip-progress.tsx`, `src/orders/route-preview.tsx`, `src/orders/next-step-button.tsx`, `src/pod/signature-pad.tsx`, `src/pod/step-indicator.tsx`, `src/demo/demo-badge.tsx`, `src/auth/sign-out-button.tsx`, `src/ui/confirm-dialog-card.tsx`
- [ ] T008 [P] Migrar a roles los archivos de Home y Fatigue que leen `palette.*`, sin cambiar su forma: `src/orders/order-card.tsx`, `src/orders/day-card.tsx`, `src/fatigue/fatigue-action-bar.tsx`, `src/fatigue/today-events.tsx`, `src/fatigue/hours-ring.tsx`
- [ ] T009 [P] Migrar a roles los archivos de Docs, Profile, la barra y Sign in que leen `palette.*`, sin cambiar su forma: `src/compliance/document-card.tsx`, `src/profile/profile-header.tsx`, `src/profile/personal-info.tsx`, `src/profile/vehicle-card.tsx`, `src/profile/my-incidents-row.tsx`, `src/profile/preferences.tsx`, `src/navigation/tab-bar.tsx`, `src/auth/sign-in-screen.tsx`
- [ ] T010 Pasar los estados compartidos a la forma nueva (radio `card`, fondo `surface`, texto `textMuted`) en `src/ui/states/empty-state.tsx`, `src/ui/states/load-error.tsx`, `src/ui/states/skeleton.tsx` y `src/ui/states/pending-sync-badge.tsx`, sin cambiar sus textos; sus tests de hoy siguen en verde
- [ ] T011 Actualizar `design-system.md`: tabla de color con los roles nuevos, estados semánticos con los valores nuevos, radios `chip`/`card`/`hero`/`full`, sombra, la barra inferior en píldora, la nota de que las `<mockup>.notes.md` mandan en el contenido y el boceto en el estilo, y que 60 px y 16 px siguen valiendo aunque el boceto use menos
- [ ] T012 Correr `fabrica-cmd lint`, `fabrica-cmd typecheck`, `fabrica-cmd test` y `fabrica-cmd e2e` sin editar ningún test de textos; listar en el PR las capturas que cambian (todas, por el color)

**Checkpoint**: la app entera usa la paleta nueva y ningún componente lee la paleta cruda. Las historias pueden empezar en paralelo.

---

## Phase 3: User Story 1 - La app entera con la identidad nueva (Priority: P1) 🎯 MVP

**Goal**: la barra inferior como píldora flotante con la pestaña activa tintada, y Sign in con el degradado verde. Las demás pantallas fuera del boceto ya cambiaron en la base común; aquí se comprueban.

**Independent Test**: recorrer Sign in, el detalle de orden, la orden en curso, el rechazo, el POD, Notifications y los incidentes: misma disposición y mismos textos que `main`, sin azul de acento, y la barra como píldora.

### Tests for User Story 1

> Escribir primero y confirmar que fallan.

- [ ] T013 [P] [US1] En `src/navigation/tab-bar.test.tsx`: la pestaña activa tiene fondo `colors.primaryTint` y texto `colors.primary`, la barra tiene radio `radius.full`, el punto de Docs usa `semantic.warning.accent` y aparece en los mismos casos que hoy, y cada pestaña mide al menos `TOUCH_TARGET_MIN`
- [ ] T014 [P] [US1] En `src/auth/sign-in-screen.test.tsx`: el fondo usa `brandGradient` y los textos y campos son los de hoy
- [ ] T015 [P] [US1] En `tests/ui.spec.ts`: capturas de Sign in y de la barra inferior en 393×852 y 360×800 con la identidad nueva

### Implementation for User Story 1

- [ ] T016 [US1] Dibujar la barra como píldora en el flujo de la pantalla (margen lateral, radio `full`, `shadow.card`, pestaña activa sobre `primaryTint`) en `src/navigation/tab-bar.tsx`, según R4 de `research.md`
- [ ] T017 [US1] Pasar Sign in al degradado `brandGradient` y a los roles nuevos en `src/auth/sign-in-screen.tsx`, sin cambiar su disposición
- [ ] T018 [US1] Recorrer con Playwright el detalle de orden, la orden en curso, el rechazo, el POD, Notifications y los incidentes en los dos viewports y anotar en el PR las capturas que cambian y por qué (solo color); corregir cualquier resto de azul con roles de `src/theme/tokens.ts`, sin tocar disposición

**Checkpoint**: la identidad nueva se ve en toda la app.

---

## Phase 4: User Story 2 - Home con el estilo nuevo (Priority: P2)

**Goal**: Home con el estilo del boceto 10, con su contenido de hoy.

**Independent Test**: con tres órdenes de prueba, Home muestra los mismos textos y acciones que `main`, con la tarjeta del día verde y las tarjetas del boceto, y sin nada marcado "Se quita".

### Tests for User Story 2

> Escribir primero y confirmar que fallan.

- [ ] T019 [P] [US2] En `src/orders/home-screen.test.tsx`: la tarjeta del día "Ready to start" tiene fondo `colors.primary`, radio `radius.hero` y "Start Day" como píldora sobre `colors.surface`; no aparecen "See all", "more orders", "Renew", "Good morning", "Good evening", "Total distance", "drive time", " km" ni " min"; se listan todas las órdenes del día; "Report incident" sigue debajo de los avisos, con su texto
- [ ] T020 [P] [US2] En `src/compliance/compliance-banner.test.tsx`: el aviso tiene fondo `semantic.warning.background`, radio `radius.card`, su texto de hoy, ningún botón "Renew", y al tocarlo abre Docs
- [ ] T021 [P] [US2] En `tests/home.spec.ts` y `tests/compliance-banner.spec.ts`: capturas de los estados que ya cubren, en los dos viewports, con el estilo nuevo

### Implementation for User Story 2

- [ ] T022 [US2] Cabecera "Home" con la campana en el estilo del boceto en `src/home/home-header.tsx`
- [ ] T023 [US2] Aviso de compliance como franja ámbar en `src/compliance/compliance-banner.tsx`
- [ ] T024 [US2] Tarjeta del día verde (radio `hero`, chip de estado, botón píldora) en sus tres formas en `src/orders/day-card.tsx`
- [ ] T025 [US2] Tarjeta de orden con el estilo del boceto (radio `card`, chip de etiqueta, recorrido con puntos, pallets y kg en celdas `surfaceMuted`) en `src/orders/order-card.tsx`
- [ ] T026 [US2] Fondo, espaciado y encabezados de la pantalla en `src/orders/home-screen.tsx`, con "Report incident" y los avisos de incidentes en su lugar de hoy

**Checkpoint**: Home con la cara nueva y el mismo contenido.

---

## Phase 5: User Story 3 - Fatigue con el estilo nuevo (Priority: P3)

**Goal**: Fatigue con el estilo del boceto 12, con su contenido de hoy.

**Independent Test**: con los estados de fatiga de prueba, Fatigue muestra los mismos textos y acciones que `main` con el estilo del boceto.

### Tests for User Story 3

> Escribir primero y confirmar que fallan.

- [ ] T027 [P] [US3] En `src/fatigue/fatigue-screen.test.tsx`: el subtítulo sigue siendo "Standard Hours · HVNL compliant"; el anillo va en tarjeta con radio `radius.hero`; el botón principal tiene radio `radius.full` y fondo `colors.primary`
- [ ] T028 [P] [US3] En `src/fatigue/fatigue-stats.test.tsx` y `src/fatigue/week-summary.test.tsx`: los tres datos van en celdas `surfaceMuted` con radio `radius.chip`, y la barra de hoy se distingue con borde `colors.primary` además del texto
- [ ] T029 [P] [US3] En `tests/fatigue.spec.ts`: capturas de los estados que ya cubre, en los dos viewports, con el estilo nuevo

### Implementation for User Story 3

- [ ] T030 [US3] Cabecera y subtítulo en el estilo del boceto en `src/fatigue/fatigue-screen.tsx`
- [ ] T031 [US3] Anillo con la pista `surfaceMuted` y los tonos nuevos del semáforo en `src/fatigue/hours-ring.tsx`
- [ ] T032 [P] [US3] Datos en celdas en `src/fatigue/fatigue-stats.tsx`
- [ ] T033 [P] [US3] Botones como píldoras en `src/fatigue/fatigue-action-bar.tsx`
- [ ] T034 [P] [US3] Tarjetas de "Today's events" y "This week" en `src/fatigue/today-events.tsx` y `src/fatigue/week-summary.tsx`

**Checkpoint**: Fatigue con la cara nueva y el mismo contenido.

---

## Phase 6: User Story 4 - Compliance con el estilo nuevo (Priority: P4)

**Goal**: Docs con el estilo del boceto 13, con su contenido de hoy.

**Independent Test**: con un documento vigente y uno por vencer, Docs muestra los mismos textos y acciones que `main` con el estilo del boceto.

### Tests for User Story 4

> Escribir primero y confirmar que fallan.

- [ ] T035 [P] [US4] En `src/compliance/document-card.test.tsx`: la tarjeta vigente tiene fondo `colors.surface` y radio `radius.card` con el chip "Valid" sobre `semantic.success.background`; la que vence pronto tiene fondo `semantic.warning.backgroundSoft` y "Upload renewed document" sobre `semantic.warning.action`; la vencida o rechazada usa `semantic.danger`
- [ ] T036 [P] [US4] En `src/compliance/compliance-screen.test.tsx` y `src/compliance/attention-banner.test.tsx`: siguen "Your documents · N total", "N documents need attention", "How alerts work" y el botón "+" en la cabecera; no aparece un botón flotante "Add document" con texto
- [ ] T037 [P] [US4] En `tests/compliance.spec.ts`: capturas de los estados que ya cubre, en los dos viewports, con el estilo nuevo

### Implementation for User Story 4

- [ ] T038 [US4] Cabecera, conteo, nota "How alerts work" (tarjeta `semantic.info`) y botón "+" en el estilo del boceto en `src/compliance/compliance-screen.tsx`
- [ ] T039 [P] [US4] Tarjetas de documento con ícono en recuadro, chip y botón píldora en `src/compliance/document-card.tsx`
- [ ] T040 [P] [US4] Aviso de atención y sección del vehículo en el estilo del boceto en `src/compliance/attention-banner.tsx` y `src/compliance/vehicle-section.tsx`

**Checkpoint**: Docs con la cara nueva y el mismo contenido.

---

## Phase 7: User Story 5 - Profile con el estilo nuevo (Priority: P5)

**Goal**: Profile con el estilo del boceto 14, con su contenido de hoy.

**Independent Test**: con un conductor y un vehículo de prueba, Profile muestra los mismos textos y acciones que `main` con el estilo del boceto, sin "Edit profile", "Settings" ni "Add".

### Tests for User Story 5

> Escribir primero y confirmar que fallan.

- [ ] T041 [P] [US5] En `src/profile/profile-screen.test.tsx`: la tarjeta del conductor tiene radio `radius.card` y conserva licencia, ABN, "Deliveries", "Rating" y "With us"; las filas de datos personales no tienen rol de botón; no aparecen "Edit profile", "Settings" ni "Add"; siguen "Preferences", "Background location", "Reports", "My incidents", "Sign out" y la versión
- [ ] T042 [P] [US5] En `tests/profile.spec.ts`: capturas de los estados que ya cubre, arriba y con scroll, en los dos viewports, con el estilo nuevo

### Implementation for User Story 5

- [ ] T043 [US5] Títulos de sección en mayúsculas pequeñas y fondo de la pantalla en `src/profile/profile-screen.tsx`
- [ ] T044 [P] [US5] Tarjeta del conductor con avatar, nombre y los tres números separados en `src/profile/profile-header.tsx`
- [ ] T045 [P] [US5] Filas de datos personales con ícono en círculo en `src/profile/personal-info.tsx`
- [ ] T046 [P] [US5] Tarjeta del vehículo con ícono y celdas `surfaceMuted` en `src/profile/vehicle-card.tsx`
- [ ] T047 [P] [US5] Preferences y "My incidents" como filas de tarjeta en `src/profile/preferences.tsx` y `src/profile/my-incidents-row.tsx`

**Checkpoint**: Profile con la cara nueva y el mismo contenido.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T048 Correr la validación de `specs/197-rediseno-visual/quickstart.md`: sin azul anterior en `src/` ni `app/`, `git diff origin/main -- src/api` vacío, y las cuatro pantallas contra su mockup y su nota en los dos viewports

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: después de Setup. Bloquea todas las historias: cambia los tokens y toca archivos de todas las pantallas (T007 a T009).
- **User Stories (Phase 3 a 7)**: todas después de Foundational, en paralelo entre sí.
- **Polish (Phase 8)**: después de las cinco historias.

### User Story Dependencies

- **US1 (P1)**: solo Foundational. Archivos: `src/navigation/tab-bar.tsx`, `src/auth/sign-in-screen.tsx` y sus tests, `tests/ui.spec.ts`.
- **US2 (P2)**: solo Foundational. Archivos: `src/home/home-header.tsx`, `src/compliance/compliance-banner.tsx`, `src/orders/day-card.tsx`, `src/orders/order-card.tsx`, `src/orders/home-screen.tsx` y sus tests, `tests/home.spec.ts`, `tests/compliance-banner.spec.ts`.
- **US3 (P3)**: solo Foundational. Archivos: `src/fatigue/*` de la pantalla y sus tests, `tests/fatigue.spec.ts`.
- **US4 (P4)**: solo Foundational. Archivos: `src/compliance/compliance-screen.tsx`, `document-card.tsx`, `attention-banner.tsx`, `vehicle-section.tsx` y sus tests, `tests/compliance.spec.ts`.
- **US5 (P5)**: solo Foundational. Archivos: `src/profile/*` de la pantalla y sus tests, `tests/profile.spec.ts`.

Ninguna historia nombra un archivo de otra. `src/compliance/compliance-banner.tsx` es de Home (US2) aunque viva en `src/compliance/`; US4 no lo toca.

### Within Each User Story

- Los tests primero, confirmados en rojo.
- Los tests de hoy que buscan textos no se editan.
- Las capturas de referencia no se regeneran a mano: las acepta una persona desde el PR.

### Parallel Opportunities

- T001 y T002 en paralelo.
- T003 y T004 en paralelo; T007, T008 y T009 en paralelo después de T005 y T006.
- Las cinco historias en paralelo después de Foundational.

---

## Parallel Example: User Story 5

```text
T041 y T042 (tests) a la vez.
Después: T044, T045, T046 y T047 a la vez, y T043 al final.
```

---

## Implementation Strategy

### MVP First

1. Setup y Foundational: con eso la app entera ya es verde.
2. US1: la barra y Sign in completan la identidad nueva.
3. Validar y mergear; cada historia de pantalla después es un PR independiente.

### Incremental Delivery

Foundational → US1 → US2 (Home, la más vista) → US3 → US4 → US5, o las
historias de pantalla en paralelo. Cada una deja su pantalla con la cara nueva
sin tocar las otras.
