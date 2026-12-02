# Research: Endurecimiento

Fase 0 del plan de E7. Cada decisión sale de leer el código de `main` en
`719a0c8` (2026-12-03), no de suposiciones.

## Lo que hay hoy

- **Errores de carga.** Cada `queryFn` lanza un `Error` genérico con el código
  dentro del texto (`GET /fatigue/status failed with 500`). Nadie distingue
  sin red, servidor, 403 o 429: todas las pantallas dicen "Check your
  connection", aunque el back haya respondido 500. Solo `NotRetryableError`
  (`src/api/not-retryable-error.ts`) corta los reintentos.
- **Textos.** Once mensajes "Could not load … Check your connection." repartidos
  en once archivos, con variantes ("Could not load this week." sin la segunda
  frase) y el de Sign in con otra forma ("Can't reach TruckConnect…").
- **Componentes de estado.** Seis `Skeleton` propios (Home, orden, Fatigue ×3,
  Docs, Notifications), dos componentes de error (`LoadError` en
  `src/orders/order-states.tsx`, `SectionError` en `src/fatigue/`), dos
  `EmptyState` y un `PendingSyncBadge` en `src/orders/`. Solo 4 de los 16
  archivos con skeleton declaran `accessibilityRole="progressbar"`.
- **Botón de reintento.** Dice "Try again" en los nueve lugares, igual que el
  mockup. La spec se alineó con ese texto.
- **Texto.** 65 archivos importan `Text` de `react-native` directamente. Nadie
  fija `maxFontSizeMultiplier`: hoy la letra del sistema crece sin tope.
- **Medición de targets.** Solo `tests/home.spec.ts` mide targets de 60px, con
  un helper local. Ninguna prueba mide el tamaño del texto.
- **Accesibilidad en e2e.** `expectNoAxeViolations` (`tests/support/app.ts`)
  corre axe sin reglas deshabilitadas, contraste incluido.
- **Etiquetas de enums.** Mapas `Record<Enum, string>` (`src/incidents/labels.ts`,
  `src/fatigue/hours-ring.tsx`, …): TypeScript exige cubrir los valores
  conocidos, pero un valor nuevo del back da `undefined` en tiempo de
  ejecución.
- **Contrato.** Los 33 endpoints de la lista de `docs/CLAUDE_MOBILE.md`
  documentan 400, 401, 403 y 429; 22 también 404. La app usa al menos uno más
  (`GET /vehicles`, en Profile): la auditoría parte del código, no de esa lista. Ninguno documenta 409, 413 ni 5xx: un 5xx es "el servidor no
  respondió" aunque el contrato no lo nombre.
- **Job de Android.** `.github/workflows/android-e2e.yml` llama a un workflow
  reutilizable del plugin (`fabrica-plugin/.github/workflows/android-e2e.yml`),
  que se actualiza con `fabrica-setup refresh`. No se puede agregar ahí un paso
  que cambie la escala de letra del emulador.

## Decisiones

### R1. Un error de API con tipo, clasificado en un solo lugar

- **Decision**: `src/api/api-failure.ts` define `ApiFailure`, un `Error` con
  `kind: "offline" | "server" | "forbidden" | "not-found" | "rate-limited" |
"rejected"` y el `status` cuando lo hay. Una función pura,
  `failureFromResponse(status)`, y otra, `failureFromThrown(error)`, lo
  construyen; `unwrapResponse` (el único helper que usan las `queryFn`) lanza
  `ApiFailure` en todo no-2xx. Un `fetch` que rechaza es `offline`. 401 no
  llega a la pantalla: lo resuelve `authMiddleware` como hoy.
- **Rationale**: FR-003 pide distinguir cuatro casos, y hoy el dato se pierde
  dentro de un string. Clasificar en un solo lugar hace que la misma situación
  diga lo mismo en todas las pantallas (FR-004).
- **Reintentos**: `forbidden`, `not-found` y `rejected` no se reintentan (el
  `retry` de `query-client.ts` mira `ApiFailure.isRetryable`, que reemplaza a
  `NotRetryableError`). `rate-limited` se reintenta con la espera de Query; la
  pantalla dice que hay que esperar, nunca descarta lo que el conductor cargó
  (perfil del stack).
- **Alternatives considered**: leer el código del mensaje del `Error` (frágil,
  ya es el problema); un `switch` en cada pantalla (once copias del mismo
  criterio).

### R2. Los textos de estado en un módulo

- **Decision**: `src/ui/states/messages.ts` exporta `loadErrorMessage(subject,
failure)`, `RETRY_LABEL = "Try again"` y los textos de vacío. El mensaje tiene
  dos frases: qué no cargó ("Could not load your hours.") y por qué, según
  `kind`:

  | kind           | Segunda frase                                                        |
  | -------------- | -------------------------------------------------------------------- |
  | `offline`      | "No signal. Check your connection."                                  |
  | `server`       | "TruckConnect did not respond. Try again in a moment."               |
  | `forbidden`    | "Your account cannot see this. Contact the office."                  |
  | `rate-limited` | "Too many tries. Wait a moment, then try again."                     |
  | `not-found`    | lo decide la pantalla (por ejemplo "This order is no longer yours.") |
  | `rejected`     | "Something in the request was not accepted. Contact the office."     |

- **Rationale**: SC-002 exige el mismo texto para la misma situación; es la
  forma más barata de garantizarlo y de probarlo.
- **Alternatives considered**: i18n completo (no hay segundo idioma; YAGNI).

### R3. Componentes de estado compartidos en `src/ui/states/`

- **Decision**: `Skeleton` (rol `progressbar`, etiqueta, bloques con alturas
  dadas), `LoadError` (variantes `screen` y `section`, mensaje de R2, botón
  "Try again", `accessibilityLiveRegion`), `EmptyState` (mensaje y acción
  opcional) y `PendingSyncBadge` (se muda de `src/orders/`). Las pantallas
  reemplazan los suyos.
- **Rationale**: seis skeletons y tres errores superan la regla de tres del
  perfil. Los defectos de rol de skeleton (FR-022) se arreglan una vez.
- **Alternatives considered**: arreglar cada copia (los defectos vuelven con la
  próxima pantalla).

### R4. El estado de una vista sale de una función pura

- **Decision**: `src/ui/states/view-state.ts` exporta `viewStateOf(query,
isEmpty)`, que devuelve una unión: `loading`, `error` (con su `ApiFailure`),
  `empty`, `ready` (con `staleError` si la última recarga falló con datos ya
  mostrados). Una pantalla con secciones combina varias con
  `combineSections`, que da un solo error si fallan todas (FR-005).
- **Sin red en la primera carga**: con `networkMode: "online"` (el valor por
  defecto), Query no falla una consulta sin red: la deja en pausa
  (`fetchStatus: "paused"`) y la pantalla se quedaría en el skeleton.
  `viewStateOf` trata "en pausa y sin datos" como `error` con `kind:
"offline"`. Al volver la red, Query la reanuda sola y la pantalla pasa a
  `ready` sin que el conductor toque nada (caso borde de la spec).
- **Rationale**: FR-005 y FR-006 son reglas de decisión, no de layout. En una
  función pura jest las prueba sin renderizar pantallas.
- **Alternatives considered**: condicionales en cada pantalla (es lo que dio
  el defecto de #44: el error de la semana tapaba el ring).

### R5. Letra del sistema hasta 130%

- **Decision**: `src/ui/text.tsx` exporta `Text` y `TextInput` que pasan
  `maxFontSizeMultiplier={MAX_FONT_SCALE}` (1.3) al componente de React
  Native. Una regla `no-restricted-imports` en `eslint.config.js` prohíbe
  importar `Text` y `TextInput` de `react-native` fuera de `src/ui/text.tsx`;
  los 65 archivos cambian el import. En web, `src/ui/font-scale.web.ts` lee
  `?fontScale=` de la URL al arrancar, lo limita a 1.3 y multiplica
  `fontSize` y `lineHeight`: así Playwright captura cada pantalla a 130%.
  En nativo, `src/ui/font-scale.ts` no hace nada: Android escala y el tope lo
  pone `maxFontSizeMultiplier`.
- **Rationale**: es la única forma de que el tope valga en toda la app sin
  depender de que cada `Text` lo recuerde. React Native 0.88 ya no admite
  `Text.defaultProps`.
- **Verificación en Android**: el workflow de Android es del plugin y no puede
  cambiar la escala del emulador. La pasada con la letra del sistema a 130% en
  el dev build la hace una persona y el PR lo dice en **⚠ Not verified**.
- **Alternatives considered**: `allowFontScaling={false}` (contradice la
  aclaración); `maxFontSizeMultiplier` en cada `Text` (65 archivos, y el
  próximo lo olvida).

### R6. Una medición de ergonomía para todas las pantallas

- **Decision**: `tests/support/ergonomics.ts` exporta
  `expectDriverErgonomics(page)`: todo elemento visible con rol `button`,
  `link`, `tab`, `radio`, `checkbox` o `switch` mide al menos 60×60, y todo
  nodo de texto visible mide al menos 16px salvo los marcados como leyenda.
  Una leyenda se marca con el componente `Caption` de `src/ui/text.tsx`, que
  en web deja `data-caption`. El helper de `tests/home.spec.ts` se mueve aquí.
  Cada spec de Playwright lo llama en cada estado, junto a
  `expectNoAxeViolations`.
- **Rationale**: SC-003 pide cero excepciones medidas, y una leyenda permitida
  tiene que ser una decisión visible en el código, no un umbral en la prueba.
- **Alternatives considered**: revisar a ojo con el ui-reviewer (no es
  repetible).

### R7. Etiqueta neutra para valores de enum desconocidos

- **Decision**: `src/format/enum-label.ts` exporta `labelFor(labels, value,
fallback)`. Recibe `string` (lo que de verdad puede llegar) y devuelve el
  `fallback` si el valor no está en el mapa. Los mapas de estado de orden, de
  documento, de incidente, de notificación y los motivos pasan por él.
- **Rationale**: FR-018. TypeScript no protege contra un valor que el back
  agregó después de generar los tipos.
- **Alternatives considered**: validar la respuesta entera con un esquema en
  tiempo de ejecución (dependencia nueva y mucho más alcance del que pide la
  spec).

### R8. La auditoría es un documento y un candado de lint

- **Decision**: `docs/api-audit.md` tiene una fila por endpoint: método y
  path, pantalla o envío que lo usa, campos que lee, enums que muestra,
  errores documentados y cómo se ven, y el hueco del contrato si lo hay.
  `no-restricted-globals` prohíbe `fetch` fuera de `src/api/client.ts`,
  `src/uploads/presigned-upload.ts` y los lectores `*.web.ts` de archivos
  locales (las excepciones de FR-017).
- **Rationale**: FR-020 pide la auditoría escrita; FR-017 se mantiene solo si
  algo lo impide en el futuro.
- **Alternatives considered**: una prueba que cruce el código con
  `openapi.json` (análisis estático propio; no paga su costo para unos 35
  endpoints).

### R9. Fatigue contra el mockup 12

- **Decision**: título centrado y etiquetas de stats en mayúsculas. A 360px
  cada tarjeta de stat tiene unos 90px de ancho útil, y "NEXT BREAK IN" en
  Inter a 16px mide más. Las etiquetas pasan a `Caption` (el design system
  admite leyendas no esenciales bajo 16px): el valor de cada stat sigue en
  16px o más y la tarjeta lleva una etiqueta accesible con etiqueta y valor.
  Sin flecha de volver.
- **Rationale**: FR-023 pide una línea en los dos viewports. La etiqueta
  acompaña al número; lo que el conductor necesita leer es el número.
- **Alternatives considered**: acortar el texto a "Next break" (se aparta del
  mockup); dos filas de stats (cambia el layout del mockup).

### R10. La prueba lenta de `pod-confirm.spec.ts`

- **Decision**: medir dónde se van los 18 a 26 s antes de tocar nada (trace de
  Playwright). La hipótesis de trabajo es la espera real del reintento de la
  cola; se reemplaza por el reloj de Playwright (`page.clock`) o por un
  disparo explícito del drenado. Subir el tiempo límite o marcarla como
  omitida queda prohibido (FR-024).
- **Rationale**: una prueba inestable en la suite le resta valor al gate.
- **Alternatives considered**: `test.slow()` (esconde el problema).
