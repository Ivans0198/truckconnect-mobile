# Data model: Órdenes y run activo

Tipos de la app para E2. Los que vienen del back son alias de
`components["schemas"]` en `src/api/schema.d.ts`, nunca escritos a mano. Lo
demás es estado de la app (la cola, la posición pendiente) o derivado con
funciones puras.

## Del contrato

| Alias en la app   | Schema                              | Uso                                          |
| ----------------- | ----------------------------------- | -------------------------------------------- |
| `Order`           | `OrderResponseDto`                  | Home, detalle, orden activa                  |
| `OrderStatus`     | `OrderStatus`                       | Ciclo, cola, etiquetas                       |
| `OrderEvent`      | `OrderEventResponseDto`             | "Today's progress"                           |
| `Eta`             | `EtaResponseDto`                    | Tarjeta de estado de la orden activa         |
| `LocationPayload` | `CreateLocationDto` / `LocationDto` | `POST /tracking/location` y cambio de estado |
| `RejectBody`      | `RejectOrderDto`                    | `POST /orders/{id}/reject`                   |
| `StatusBody`      | `UpdateOrderStatusDto`              | `POST /orders/{id}/status`                   |

Campos de `Order` que la app lee: `id`, `orderNumber`, `status`,
`pickup*` y `delivery*` (dirección, suburbio, código postal, lat/lng,
contacto, teléfono, instrucciones), `pickupWindowStart/End`,
`deliveryWindowStart/End` (nullable), `totalPallets`, `totalSpaces`,
`totalWeightKg`, `maxHeightM`, `description`, `specialInstructions`,
`requiresTailLift`, `externalReference`, `estimatedDistanceKm`,
`driverPayoutCents`, `acceptedAt`, `pickedUpAt`, `cancellationReason`,
`events`. Los campos de admin (`priceTotalCents`, `ourMarginCents`...) no se
muestran.

## Ciclo del viaje (`src/orders/lifecycle.ts`)

```text
ASSIGNED ──Accept & Start──▶ ACCEPTED ──▶ EN_ROUTE_PICKUP ──▶ AT_PICKUP ──▶ LOADING
                                                                              │
          DELIVERED (E3, POD) ◀── AT_DELIVERY ◀── IN_TRANSIT ◀────────────────┘
```

```ts
type TripStatus =
  "EN_ROUTE_PICKUP" | "AT_PICKUP" | "LOADING" | "IN_TRANSIT" | "AT_DELIVERY";

type TripStep = {
  status: OrderStatus; // ACCEPTED o un TripStatus
  label: string; // "En route to pickup"
  nextAction:
    // lo que hace el botón verde
    | { kind: "advance"; to: TripStatus; label: string } // "Arrived at Pickup"
    | { kind: "pod"; label: "Complete delivery" };
  stop: "pickup" | "delivery"; // qué parada muestra la pantalla
};
```

| Estado          | Texto del estado   | Botón                   | Parada   |
| --------------- | ------------------ | ----------------------- | -------- |
| ACCEPTED        | Accepted           | Start trip to pickup    | pickup   |
| EN_ROUTE_PICKUP | En route to pickup | Arrived at Pickup       | pickup   |
| AT_PICKUP       | At pickup          | Start Loading           | pickup   |
| LOADING         | Loading            | Depart to Delivery      | pickup   |
| IN_TRANSIT      | In transit         | Arrived at Delivery     | delivery |
| AT_DELIVERY     | At delivery        | Complete delivery (POD) | delivery |

Funciones puras: `tripStepOf(status)`, `nextStatusOf(status)`,
`isInProgress(status)` (ACCEPTED a AT_DELIVERY), `isAtOrAfter(actual,
requested)` (para el "paso repetido" de la cola).

## Lista de hoy (`src/orders/today.ts`)

```ts
type OrderBadge =
  "next-up" | "scheduled" | "in-progress" | "delivered" | "cancelled";

type TodayOrder = { order: Order; badge: OrderBadge; hasPendingSync: boolean };

type DayCard =
  | {
      kind: "ready";
      orderCount: number;
      firstPickup: { at: string; suburb: string } | null;
    }
  | { kind: "in-progress"; order: Order } // abre la orden activa
  | { kind: "next"; order: Order } // abre el detalle
  | { kind: "done" }; // día empezado, nada pendiente
```

- `buildTodayList(today, inProgress, pending)`: une sin repetir ids, aplica los
  cambios pendientes, ordena por `pickupWindowStart` y pone las etiquetas.
  "Next up" es la primera que no está entregada, cancelada ni en curso.
- `dayCardFor(fatigueState, list)`: `off_duty` → `ready`, también con la lista
  vacía (`orderCount: 0`, `firstPickup: null`: la tarjeta dice "No orders
  today" y ofrece "Start Day" igual, aclaración 6); si no, la orden en curso,
  la próxima, o `done` (día empezado sin nada pendiente, incluido sin órdenes).
- `activeOrderOf(list)`: la orden en curso más antigua por `pickupWindowStart`
  (edge case "Dos órdenes en curso").

## Aceptar (`src/orders/accept-and-start.ts`)

```ts
type AcceptStep = "start-day" | "accept" | "start-trip";

type AcceptOutcome =
  | { kind: "started"; order: Order }
  | {
      kind: "failed";
      step: AcceptStep;
      reason: "offline" | "rate-limited" | "rejected" | "server";
    };

type AcceptAvailability =
  | { kind: "available"; startsDay: boolean } // startsDay: muestra "Starts your day"
  | { kind: "busy" } // "Finish your current order first"
  | { kind: "blocked"; reasons: AcceptanceBlockReason[] }
  | { kind: "checking" }
  | { kind: "check-failed" };
```

`acceptAvailabilityOf({ acceptance, activeOrder, fatigueState })` combina la
regla de E4/E5 con la orden en curso (FR-011, FR-012a).

## Rechazar (`src/orders/reject-reasons.ts`)

```ts
const REJECT_REASONS = [
  "Not enough hours left",
  "Vehicle issue",
  "Can't make the pickup window",
  "Personal reason",
] as const;

type RejectChoice =
  | { kind: "preset"; reason: (typeof REJECT_REASONS)[number] }
  | { kind: "other"; text: string };

type RejectValidation =
  { kind: "valid"; reason: string } | { kind: "invalid"; message: string };
```

`REJECT_REASON_MIN = 3`, `REJECT_REASON_MAX = 500` (de `RejectOrderDto`).

## Cola offline (`src/offline/`)

```ts
type QueuedAction = {
  id: string; // generado en el teléfono
  driverId: string; // cuenta de E1 que hizo el cambio
  createdAt: string; // ISO, hora del teléfono
  attempts: number;
} & QueuedPayload;

type QueuedPayload = {
  kind: "order-status";
  orderId: string;
  status: TripStatus;
  location: LocationPayload | null;
};
// E3 suma { kind: "pod"; ... }, E6 { kind: "incident"; ... }

type SendResult = "done" | "retry" | "rejected";

type QueueNotice = { orderId: string; orderNumber: string; message: string }; // aviso tras un rechazo
```

- Invariante: los elementos de una orden se mandan en orden de `createdAt`; un
  elemento no se manda si hay uno anterior de la misma orden en la cola.
- `applyPendingChanges(order, queue)`: devuelve la orden con `status` del último
  `order-status` pendiente de esa orden, `hasPendingSync` y `pendingSteps`
  (`{ status, tappedAt }[]`, con `tappedAt` = `createdAt` del elemento).
  "Today's progress" muestra `tappedAt` en esos pasos mientras estén pendientes
  (FR-023a). El back no recibe `createdAt`: al sincronizar, la hora del paso es
  la del evento que devuelve el back (hueco 6 del plan maestro).
- `pendingCountFor(driverId, queue)`: para "Pending sync" y el logout.
- `classifyResult(response | networkError)`: ver R6.
- Persistencia: un archivo JSON (`offline-queue.json`) en el directorio de
  documentos; `localStorage` en web.

## Seguimiento (`src/tracking/`)

```ts
type Fix = {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  capturedAt: number; // ms epoch; solo elige la más reciente, no se envía
};

type TrackingMode = "moving" | "stationary";

type TrackingPermission =
  "granted" | "foreground-only" | "denied" | "undetermined" | "unavailable";

type TrackingState =
  | { kind: "idle" }
  | {
      kind: "running";
      orderId: string;
      orderNumber: string;
      mode: TrackingMode;
    };
```

- `pickLatestFix(fixes)`: la de `capturedAt` mayor; lista vacía → `null`.
- `toLocationPayload(fix, batteryLevel)`: `CreateLocationDto`, sin campos
  `null`, `heading` y `speed` dentro de los rangos del contrato, batería en 0 a 100.
- `trackingModeFor(recentFixes, now)`: ver R8 (`STATIONARY_AFTER_MS =
300_000`, `STATIONARY_RADIUS_M = 50`).
- Posición pendiente: un solo `Fix` guardado junto a la cola, reemplazado por
  cada nuevo y borrado al parar el seguimiento.
- Última posición: la misma pendiente o la última enviada, en memoria y en el
  archivo; la usa el cambio de estado (FR-019).
