# Endpoints que usa E2

Todos con el cliente tipado de `src/api/client.ts` (con el middleware de
sesión). Ningún otro path ni campo: si no está en `docs/openapi.json`, no
existe.

| Endpoint                               | Para qué                                         | Historia | Key de Query / quién lo llama                          |
| -------------------------------------- | ------------------------------------------------ | -------- | ------------------------------------------------------ |
| `GET /orders` con `from`, `to`, `sort` | Órdenes con pickup hoy (Melbourne)               | US1      | `["orders", "today"]`                                  |
| `GET /orders` con `status=in_progress` | Órdenes en curso, aunque sean de ayer            | US1, US5 | `["orders", "in-progress"]`                            |
| `GET /orders/{id}`                     | Detalle, orden activa, "paso repetido"           | US2–US4  | `["orders", id]`                                       |
| `POST /fatigue/start-day`              | "Start Day" y el primer paso de "Accept & Start" | US1, US2 | mutación de E4 (`useFatigueAction`) y `acceptAndStart` |
| `GET /fatigue/status`                  | Forma de "Your day", sección de fatiga           | US1, US3 | `FATIGUE_STATUS_KEY` de E4                             |
| `POST /orders/{id}/accept`             | Aceptar                                          | US2      | `acceptAndStart`                                       |
| `POST /orders/{id}/status`             | Pasar a EN_ROUTE_PICKUP y cada paso              | US2–US4  | `acceptAndStart` y el drenador de la cola              |
| `POST /orders/{id}/reject`             | Rechazar con `{ reason }`                        | US2      | mutación del modal de rechazo                          |
| `GET /tracking/order/{id}/eta`         | ETA, km restantes, hora de llegada               | US3      | `["orders", id, "eta"]`                                |
| `POST /tracking/location`              | La posición más reciente de cada entrega         | US5      | la tarea de ubicación                                  |

Además, sin cambios, lo que E4 y E5 ya leen para la regla de aceptar
(`GET /fatigue/status`, `GET /fatigue/week-summary`,
`GET /compliance/documents`) y la cuenta de E1 (`GET /auth/me`) para el
`driverId` de la cola.

## Detalles del contrato que importan

- `GET /orders` exige `page` y `limit` (máximo 100). Si `total > limit`, la
  query lanza un error con nombre (R1).
- `status=in_progress` es un alias del back: ACCEPTED, EN_ROUTE_PICKUP,
  AT_PICKUP, LOADING, IN_TRANSIT y AT_DELIVERY.
- `POST /orders/{id}/status` recibe `{ status, location? }`. `location` es un
  `LocationDto` (`lat`, `lng` obligatorios; `accuracy`, `speed`, `heading`,
  `batteryLevel` opcionales). No lleva hora: un cambio que sale de la cola
  queda en el back con la hora de llegada, no con la del toque (hueco 6 del
  plan maestro, FR-023a).
- `POST /tracking/location` recibe un `CreateLocationDto`, sin `orderId` ni
  hora de captura: el back asocia la posición al conductor y le pone la hora de
  llegada (hueco 1 del plan maestro, aclaración 1).
- `GET /tracking/order/{id}/eta` puede responder `null` ("null if
  untrackable"); el fetcher lo devuelve como `null`, no como error.
- `RejectOrderDto.reason`: 3 a 500 caracteres.
- Errores: `ApiErrorDto` (`statusCode`, `message` string o lista). 400, 403
  y 404 en una acción de la cola son rechazos definitivos; 429 y 5xx, reintento.

## Lo que el contrato no da (y la spec ya decidió)

- Nombre del cliente: `GET /clients/{id}` es solo admin. Se muestra
  `externalReference`.
- Duración estimada antes de aceptar: no hay campo. Se omite.
- Preferencias del conductor: `PATCH /users/{id}` no las tiene. La fila
  "Background location" solo lee el permiso del teléfono.
