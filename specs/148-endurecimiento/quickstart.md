# Quickstart: validar Endurecimiento

Cómo comprobar que E7 cumple la spec. Los comandos son los de
`factory.json` → `commands`.

## Prerrequisitos

- `pnpm install` y `pnpm gen:api` al día con `docs/openapi.json`.
- Para Playwright: nada escucha en el puerto de `factory.json` → `appUrl`.
- Para la pasada en Android: un emulador o teléfono con el dev build
  (`pnpm android`).

## Automático

| Qué                                                               | Comando                  | Prueba                                      |
| ----------------------------------------------------------------- | ------------------------ | ------------------------------------------- |
| Clasificación de fallos, textos, `viewStateOf`, etiquetas de enum | `pnpm test`              | US1 y US3 (FR-003 a FR-006, FR-018, FR-019) |
| Cada pantalla en loading, empty, cada error y ready               | `pnpm test` y `pnpm e2e` | US1 (escenarios 1 a 9)                      |
| Targets, texto y scroll en los dos viewports y a 130%             | `pnpm e2e`               | US2, SC-003, SC-007                         |
| axe sin hallazgos en todos los estados                            | `pnpm e2e`               | US2, SC-004                                 |
| Ningún `fetch` ni `Text` de `react-native` fuera de lo permitido  | `pnpm lint`              | FR-017, FR-016                              |
| Tipos                                                             | `pnpm typecheck`         |                                             |

`tests/pod-confirm.spec.ts` se corre tres veces seguidas con la suite
completa y pasa las tres (FR-024).

## Revisión

- `docs/api-audit.md` tiene una fila por cada endpoint que aparece en el
  código (buscar `api.GET`, `api.POST`, `api.PATCH`); cada error de la fila
  remite a una prueba (SC-005).
- El ui-reviewer pasa las nueve preguntas de `design-system.md` sobre
  Notifications, Report incident, My incidents y el detalle de un incidente,
  en cada estado (US4).
- Las capturas de Fatigue muestran el título centrado, las etiquetas en
  mayúsculas y "Next break in" en una línea en 360×800 (US5).

## Manual (lo hace una persona, no lo corre ningún job)

1. En Android, Ajustes → Pantalla → Tamaño de fuente al máximo. Abrir Home,
   una orden, Fatigue, Docs, Profile y Report incident: el texto creció hasta
   130% y no más, y nada se corta (FR-016).
2. Con TalkBack activo, recorrer Home y una orden: cada control dice qué es, y
   un skeleton se anuncia como carga.
3. En modo avión, abrir Docs y Notifications: el mensaje dice que no hay
   señal; al quitar el modo avión, la pantalla carga sola.
