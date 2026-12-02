# Contrato: chequeos de ergonomía y accesibilidad en e2e

Lo que cada spec de Playwright (`tests/*.spec.ts`) corre sobre cada estado que
captura, en los dos viewports (393×852 y 360×800).

## `expectDriverErgonomics(page)` (`tests/support/ergonomics.ts`)

Falla con la lista de lo que no cumple (nombre accesible, medida y regla), no
en el primer elemento.

| Regla   | Qué mide                                                                                      | Umbral                                   |
| ------- | --------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Targets | Caja de todo elemento visible con rol `button`, `link`, `tab`, `radio`, `checkbox` o `switch` | ancho y alto ≥ 60px                      |
| Texto   | `font-size` calculado de todo nodo de texto visible                                           | ≥ 16px, salvo dentro de `[data-caption]` |
| Scroll  | `scrollWidth` del documento                                                                   | ≤ ancho del viewport                     |

## `expectNoAxeViolations(page)` (ya existe en `tests/support/app.ts`)

Sin reglas deshabilitadas. Cubre contraste, roles, etiquetas y nombres
accesibles. Se llama también en los estados nuevos (skeleton, error por cada
`kind`, vacío).

## Letra a 130%

`openAt(page, path, { fontScale: 1.3 })` agrega `?fontScale=1.3` a la URL.
`src/ui/font-scale.web.ts` lo lee al arrancar y lo limita a `MAX_FONT_SCALE`.
Cada pantalla tiene una captura a 130% en los dos viewports, con
`expectDriverErgonomics` en lugar del tamaño mínimo de texto (que a 130% se
cumple de sobra).

## Capturas

Una por estado y viewport, con `expect.soft` o una por test (reglas de la
fábrica). Los estados de error van uno por `kind` que la pantalla puede
mostrar. Con el reloj fijo (`FIXED_NOW`) y sin skeleton en las capturas de
`ready`.
