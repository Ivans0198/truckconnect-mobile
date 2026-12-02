# Implementation Plan: Endurecimiento

**Branch**: `spec-148` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Generated with**: fabrica 0.5.33, Spec Kit 1.2.2

**Input**: Feature specification from `/specs/148-endurecimiento/spec.md`

## Summary

E7 deja todas las pantallas de E1 a E6 con las mismas reglas. Los fallos del
back pasan a tener tipo (`ApiFailure`: sin red, servidor, sin permiso, no
encontrado, demasiados intentos, rechazado), clasificados en un solo lugar.
Las pantallas usan skeleton, error, vacío y "Pending sync" compartidos en
`src/ui/states/`, con los textos de un solo módulo, y una función pura decide
qué estado mostrar. El texto pasa por un `Text` propio con tope de 130% para
la letra del sistema. Un chequeo de ergonomía en Playwright mide targets, texto
y scroll en cada estado y viewport. La auditoría del contrato queda en
`docs/api-audit.md`, con lint que impide pedir al back por fuera del cliente
generado. Fatigue se acerca al mockup 12 y se estabiliza la prueba lenta del
POD. Ver [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript strict, React Native 0.88, Expo SDK 58

**Primary Dependencies**: Expo Router, TanStack Query v5, `openapi-fetch` con
tipos de `pnpm gen:api`, `expo-network`. Ninguna dependencia nueva.

**Storage**: N/A (no cambia lo persistido)

**Testing**: jest-expo con Testing Library y msw; Playwright con
`@axe-core/playwright` sobre Expo web; Maestro sin flujos nuevos

**Target Platform**: Android (dev build); Expo web solo para pruebas y revisión

**Project Type**: mobile-app

**Performance Goals**: sin metas nuevas; ningún estado agrega pedidos al back

**Constraints**: targets ≥ 60×60, texto esencial ≥ 16px, contraste ≥ 4.5:1,
letra del sistema hasta 130%, viewports 393×852 y 360×800, sin pantallas ni
rutas nuevas

**Scale/Scope**: 15 pantallas, unos 35 endpoints, unos 65 archivos con `Text`

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio                    | Cómo lo cumple el plan                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Test-first                | Cada pieza nueva (`ApiFailure`, `viewStateOf`, `labelFor`, los textos, el chequeo de ergonomía) nace de una prueba que falla. En cada pantalla, la prueba del estado nuevo va antes del cambio.                                                                                                                                                                                           |
| II. Historias independientes | Las historias se reparten por zona (US1 Sign in, Home, orden y POD; US2 Fatigue; US3 Docs y Profile; US4 Notifications e Incidents; US5 la auditoría). Lo que todas usan (`ApiFailure`, `src/ui/states/`, `src/ui/text.tsx` con el cambio de los imports, `labelFor`, el chequeo de ergonomía) va en Foundational. Después, las cinco se entregan solas y no cambian los mismos archivos. |
| III. Spec fija               | El plan no cambia la spec. La única edición, "Retry" por "Try again", se hizo antes del merge, en este mismo PR, para seguir a la app y al mockup.                                                                                                                                                                                                                                        |
| IV. Perfil del stack         | Tipos estrictos y uniones discriminadas (`ApiFailure`, `ViewState`); sin valores mágicos (`MAX_FONT_SCALE`, `TOUCH_TARGET_MIN`); textos y estilos de tokens; consultas por el cliente generado; pruebas por rol y texto; `429` nunca descarta lo cargado. Ver Complexity Tracking para la única excepción.                                                                                |

**Re-check después del diseño**: sin violaciones nuevas. El parámetro
`fontScale` de web está justificado abajo.

## Project Structure

### Documentation (this feature)

```text
specs/148-endurecimiento/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── ui-states.md
│   └── ergonomics-checks.md
└── tasks.md             # lo crea /fabrica:tasks
```

### Source Code (repository root)

```text
src/
├── api/
│   ├── api-failure.ts          # nuevo: ApiFailure y su clasificación
│   ├── query-client.ts         # retry según ApiFailure.isRetryable
│   └── not-retryable-error.ts  # se elimina (lo reemplaza ApiFailure)
├── ui/
│   ├── text.tsx                # nuevo: Text, TextInput, Caption, MAX_FONT_SCALE
│   ├── font-scale.ts           # nuevo: nativo, no hace nada
│   ├── font-scale.web.ts       # nuevo: ?fontScale= para Playwright
│   └── states/                 # nuevo
│       ├── messages.ts
│       ├── view-state.ts
│       ├── skeleton.tsx
│       ├── load-error.tsx
│       ├── empty-state.tsx
│       └── pending-sync-badge.tsx   # desde src/orders/
├── format/enum-label.ts        # nuevo: labelFor
├── orders/ fatigue/ compliance/ profile/ notifications/ incidents/ pod/ auth/
│                               # cada pantalla usa src/ui/states y src/ui/text
└── compliance/type-picker.tsx  # estado presionado (FR-022)

tests/
├── support/ergonomics.ts       # nuevo: expectDriverErgonomics, openAt con fontScale
└── *.spec.ts                   # estados nuevos, 130% y ergonomía en cada uno

docs/
├── api-audit.md                # nuevo: la auditoría del contrato
└── plan-maestro.md             # huecos nuevos, si la auditoría los encuentra

eslint.config.js                # no-restricted-imports (Text) y no-restricted-globals (fetch)
```

**Structure Decision**: un solo proyecto Expo, con la estructura que ya tiene.
Lo compartido entra en `src/api/`, `src/ui/` y `src/format/`, donde ya viven
las piezas comunes; las pantallas se quedan en su carpeta de dominio.

## Orden sugerido

1. **Foundational**: `ApiFailure` y `unwrapResponse` con el `retry` del
   `queryClient`; `messages.ts`; `viewStateOf` y `combineSections`; los
   componentes de `src/ui/states/`; `src/ui/text.tsx` con `font-scale`, el
   cambio de imports en los 65 archivos y la regla de lint; `labelFor`;
   `expectDriverErgonomics` y `openAt` con `fontScale`. Las `queryFn` pasan a
   `unwrapResponse` aquí, porque viven en archivos `queries.ts` que comparten
   varias zonas.
2. **US1 a US5**, en paralelo: cada zona adopta los estados compartidos,
   `labelFor`, el chequeo de ergonomía y las capturas a 130% en sus pantallas
   y en sus specs de Playwright. US5 escribe la auditoría y la regla de lint de
   `fetch`.
3. **Polish**: la prueba lenta del POD y el cierre en `docs/plan-maestro.md`.

## Riesgos

- **Muchas capturas cambian.** Las cinco zonas tocan casi todas las pantallas. Cada
  PR lista las capturas desde el job visual, y una persona las acepta.
- **El cambio de imports de `Text` toca 65 archivos.** Es mecánico, pero choca
  con cualquier rama abierta. Va en Foundational, en una issue propia, antes
  de que arranquen las zonas.
- **La letra a 130% en Android no la prueba ningún job.** Queda en
  **⚠ Not verified** de cada PR que la toque, con la pasada manual de
  `quickstart.md`.

## Complexity Tracking

| Violation                                                                                                               | Why Needed                                                                                                                                                                             | Simpler Alternative Rejected Because                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/ui/font-scale.web.ts` lee `?fontScale=` de la URL: una entrada que solo usan las pruebas, dentro del bundle de web | Es la única forma de que Playwright capture las pantallas a 130% (FR-016, SC-007): React Native web no escala el texto con la letra del sistema y el workflow de Android es del plugin | Cambiar la escala del emulador en el job de Android: el workflow es reutilizable y no admite pasos propios. Revisar solo a mano: no es repetible ni deja capturas. El bundle de web no se distribuye (la app sale para Android), así que el parámetro no llega a ningún conductor. |
