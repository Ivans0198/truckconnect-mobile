# Data Model: Endurecimiento

E7 no agrega datos del back ni datos persistidos. Los tres modelos son tipos
de la app que ordenan cómo se muestran los datos que ya existen.

## ApiFailure

Por qué falló un pedido al back. Lo construye `src/api/api-failure.ts` y lo
lanza toda `queryFn` (research R1).

| Campo         | Tipo                                                                                  | Regla                                               |
| ------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `kind`        | `"offline" \| "server" \| "forbidden" \| "not-found" \| "rate-limited" \| "rejected"` | Sale del status o del error de red, nunca del texto |
| `status`      | `number \| undefined`                                                                 | Vacío solo para `offline`                           |
| `isRetryable` | `boolean` (derivado)                                                                  | `false` para `forbidden`, `not-found` y `rejected`  |

Clasificación:

| Origen                                  | `kind`                                                              |
| --------------------------------------- | ------------------------------------------------------------------- |
| `fetch` rechaza (sin red, DNS, timeout) | `offline`                                                           |
| 400                                     | `rejected`                                                          |
| 401                                     | no llega a la pantalla: `authMiddleware` renueva o vuelve a Sign in |
| 403                                     | `forbidden`                                                         |
| 404                                     | `not-found`                                                         |
| 429                                     | `rate-limited`                                                      |
| 5xx o cualquier otro no-2xx             | `server`                                                            |

## ViewState

El estado de una pantalla o sección con datos (research R4). Unión
discriminada por `status`:

| `status`  | Datos                               | Cuándo                                                                   |
| --------- | ----------------------------------- | ------------------------------------------------------------------------ |
| `loading` | ninguno                             | primera carga en curso                                                   |
| `error`   | `failure: ApiFailure`               | primera carga fallida, o en pausa por falta de red sin datos (`offline`) |
| `empty`   | ninguno                             | respuesta exitosa sin elementos                                          |
| `ready`   | `data`, `staleFailure?: ApiFailure` | hay datos; `staleFailure` si la última recarga falló                     |

Transiciones:

```text
loading ──ok, vacío──> empty
loading ──ok──> ready
loading ──falla o pausa sin red──> error
error ──"Try again" o vuelve la red──> loading
ready ──recarga falla──> ready (con staleFailure)
ready ──recarga ok──> ready (sin staleFailure)
```

Varias secciones (`combineSections`): si todas están en `error`, la pantalla
muestra un solo `error`; si no, cada sección muestra el suyo.

"Pending sync" no es un `ViewState`: es una marca por elemento que la cola
offline ya calcula (`src/offline/pending.ts`) y que se muestra con el mismo
`PendingSyncBadge` en todas partes.

## Fila de la auditoría

Una por endpoint en `docs/api-audit.md` (research R8).

| Campo             | Contenido                                                                              |
| ----------------- | -------------------------------------------------------------------------------------- |
| Endpoint          | método y path del contrato                                                             |
| Lo usa            | pantalla, hook o sender de la cola                                                     |
| Campos que lee    | los de la respuesta que la app muestra o usa                                           |
| Enums que muestra | y la etiqueta neutra que usa si llega uno desconocido                                  |
| Errores           | cada código documentado y el mensaje que se ve                                         |
| Hueco             | lo que la app necesita y el contrato no tiene, con su número en `docs/plan-maestro.md` |
