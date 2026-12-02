# Contrato: estados de pantalla compartidos

Lo que `src/ui/states/` ofrece a las pantallas y lo que cada pantalla se
compromete a usar. Una historia de E7 que toca una pantalla la deja usando
esto y nada propio.

## Módulos

| Módulo                                 | Exporta                                                                    | Para qué                                               |
| -------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| `src/api/api-failure.ts`               | `ApiFailure`, `failureFromResponse`, `failureFromThrown`, `unwrapResponse` | Clasificar todo fallo (ver `data-model.md`)            |
| `src/ui/states/messages.ts`            | `loadErrorMessage(subject, failure)`, `RETRY_LABEL`, textos de vacío       | Un solo lugar para los textos (FR-004)                 |
| `src/ui/states/view-state.ts`          | `viewStateOf`, `combineSections`, tipo `ViewState`                         | Decidir qué estado se muestra (FR-005, FR-006)         |
| `src/ui/states/skeleton.tsx`           | `Skeleton({ label, blocks })`                                              | Carga: rol `progressbar` y etiqueta                    |
| `src/ui/states/load-error.tsx`         | `LoadError({ subject, failure, onRetry, variant })`                        | Error con "Try again"; `variant`: `screen` o `section` |
| `src/ui/states/empty-state.tsx`        | `EmptyState({ message, action? })`                                         | Vacío con acción opcional                              |
| `src/ui/states/pending-sync-badge.tsx` | `PendingSyncBadge`                                                         | Se muda desde `src/orders/` sin cambiar su aspecto     |
| `src/ui/text.tsx`                      | `Text`, `TextInput`, `Caption`, `MAX_FONT_SCALE`                           | Tope de 130% y leyendas marcadas (research R5, R6)     |
| `src/format/enum-label.ts`             | `labelFor(labels, value, fallback)`                                        | Etiqueta neutra para valores desconocidos              |

## Reglas para las pantallas

1. Una pantalla con datos obtiene su estado con `viewStateOf` y muestra
   exactamente uno de `Skeleton`, `LoadError`, `EmptyState` o sus datos.
2. Ninguna pantalla escribe un texto de error, de carga o el texto del botón
   de reintento: los toma de `messages.ts`. Solo el `subject` ("your hours",
   "this order") es propio.
3. `LoadError` con `failure.isRetryable === false` no muestra "Try again"
   (no hay nada que reintentar), y sí la salida que la pantalla ofrezca
   ("Back").
4. Con `ready` y `staleFailure`, la pantalla sigue mostrando los datos; puede
   mostrar un aviso discreto, nunca un `LoadError` de pantalla completa.
5. Un indicador pequeño (`ActivityIndicator`) solo se permite al cargar más
   elementos al final de una lista. Si cargar más falla, `LoadError` con
   `variant: "section"` va al final de la lista y lo ya cargado se queda.
6. Ningún archivo fuera de `src/ui/text.tsx` importa `Text` o `TextInput` de
   `react-native` (lo impide lint).

## Textos

Los fija `messages.ts`; la tabla de la segunda frase por `kind` está en
`research.md` (R2). Las pruebas de jest de cada pantalla buscan esos textos
por su valor exportado, no copiados a mano.
