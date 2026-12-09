# Implementation Plan: Rediseño visual

**Branch**: `spec-197` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Generated with**: fabrica 0.5.54, Spec Kit 1.2.2

**Input**: Feature specification from `/specs/197-rediseno-visual/spec.md`

## Summary

E8 cambia la cara de la app sin cambiar lo que hace. La paleta verde del boceto
entra en `src/theme/tokens.ts` como roles con nombre (acento, tinte, fondo,
textos, estados), y ningún componente vuelve a leer un color crudo: hoy 28
archivos usan `palette.*` directamente, y una regla de lint lo impide desde la
base común. Con los roles cambiados, toda la app cambia de color en un solo
paso, y las pantallas fuera del boceto quedan listas sin tocar su disposición.
Después, cada historia lleva una pantalla al estilo de su boceto (tarjetas de
radio 24, tarjeta principal de 28, chips y píldoras), sin agregar ni quitar
textos, acciones ni llamadas a la API. La barra inferior pasa a ser una
píldora que sigue en el flujo de la pantalla, así ninguna pantalla tiene que
dejar espacio debajo. Ver [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript strict, React Native 0.88, Expo SDK 58

**Primary Dependencies**: Expo Router, TanStack Query v5, `expo-linear-gradient`
(ya instalado, para Sign in), `react-native-svg` (ya instalado, para el anillo
e íconos). Ninguna dependencia nueva.

**Storage**: N/A (no cambia nada persistido)

**Testing**: jest-expo con Testing Library y msw (`pnpm test`); Playwright con
axe sobre Expo web (`pnpm e2e`), incluido `tests/ergonomics.spec.ts` (60 px,
16 px, sin scroll horizontal); ESLint probado desde jest como en
`src/ui/text-lint.test.ts`.

**Target Platform**: Android (development build) y Expo web para las pruebas
visuales; viewports 393×852 y 360×800.

**Project Type**: mobile-app

**Performance Goals**: sin cambios. El rediseño no agrega pedidos ni
animaciones nuevas.

**Constraints**: los textos visibles y las etiquetas de accesibilidad no
cambian (SC-002); las llamadas a la API no cambian (SC-006); 60 px por control
y 16 px por texto que se lee (FR-008); contraste 4.5:1.

**Scale/Scope**: 4 pantallas con el estilo del boceto, 11 pantallas que solo
cambian de color, 28 archivos que dejan de leer la paleta cruda, 4 mockups
reemplazados.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio | Cómo lo cumple el plan | Estado |
| --- | --- | --- |
| I. Test primero | Cada historia empieza con sus tests: estilos que el boceto decide (fondo de la tarjeta del día, tarjeta ámbar, pestaña activa sobre el tinte) con `toHaveStyle`, la ausencia de lo que el boceto dibuja y no se construye, y las capturas de Playwright de cada estado. En la base común, la regla de lint y el contraste de los roles se prueban antes de existir. Los tests de hoy que buscan textos quedan sin cambios: son la red que prueba SC-002. | Cumple |
| II. Historias independientes | La base común cambia los tokens, migra los 28 archivos a roles y deja los componentes compartidos (estados, botones de diálogo) con el estilo nuevo. Después, cada historia toca solo los archivos de su pantalla; ninguna depende de otra. | Cumple |
| III. Spec fija | Lo que el boceto dibuja y no existe está decidido en la spec (tabla por pantalla). Si al construir aparece un elemento que la tabla no cubre, se para y se pregunta. | Cumple |
| IV. Perfil del stack | Colores, radios y tamaños salen de `tokens.ts` (Styles, mandatory); 60/16 se mantienen (Driver ergonomics, mandatory); estados con texto o ícono además del color (Accessibility, mandatory); ninguna dependencia nueva. | Cumple |

Re-check después del diseño: sin cambios. No hay violaciones que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/197-rediseno-visual/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones
├── data-model.md        # Fase 1: roles de color y forma
├── quickstart.md        # Fase 1: cómo validar
├── contracts/
│   └── theme-tokens.md  # Fase 1: los roles que los componentes pueden leer
└── tasks.md             # /fabrica:tasks
```

### Source Code (repository root)

```text
docs/
├── mockups/                      # 10, 12, 13, 14 reemplazados + notas
│   ├── 10_driver_home.{html,png,notes.md}
│   ├── 12_driver_fatigue.{html,png,notes.md}
│   ├── 13_driver_compliance.{html,png,notes.md}
│   └── 14_driver_profile.{html,png,notes.md}
design-system.md                  # paleta, radios, barra inferior

src/
├── theme/
│   ├── tokens.ts                 # paleta nueva, roles, radios
│   ├── tokens.test.ts            # contraste de los pares de roles
│   └── palette-lint.test.ts      # la regla que impide palette.* fuera de tokens
├── navigation/tab-bar.tsx        # píldora flotante (US1)
├── auth/sign-in-screen.tsx       # degradado verde (US1)
├── ui/…                          # estados y diálogo con los radios nuevos (base común)
├── orders/                       # Home: home-screen, day-card, order-card (US2)
├── home/home-header.tsx          # (US2)
├── compliance/compliance-banner.tsx  # franja de Home (US2)
├── fatigue/                      # (US3)
├── compliance/                   # Docs: compliance-screen, document-card, attention-banner, vehicle-section (US4)
└── profile/                      # (US5)

eslint.config.js                  # regla no-restricted-syntax para palette.*
tests/*.spec.ts                   # capturas; las de referencia las acepta una persona
```

**Structure Decision**: un solo proyecto Expo. Nada nuevo en `app/`: las
rutas no cambian. La base común concentra todo lo que más de una historia
tocaría (tokens, la migración de los 28 archivos, la regla de lint, los
estados compartidos, `design-system.md` y los mockups), así cada historia
cambia solo los archivos de su pantalla.

## Complexity Tracking

Sin violaciones de la constitución que justificar.
