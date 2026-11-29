# La cola offline (para E2, E3 y E6)

`src/offline/` es la única cola de la app (FR-020 a FR-025). E2 la crea con
`kind: "order-status"`; E3 (POD) y E6 (incidentes) suman su `kind` sin crear
otra cola. Tipos en [../data-model.md](../data-model.md).

## Interfaz

```ts
// Encolar. Devuelve el elemento creado. Dispara un drenado si hay red.
enqueue(payload: QueuedPayload, driverId: string): QueuedAction;

// Lectura para pantallas (hooks sobre el store de Zustand).
usePendingActions(driverId: string): QueuedAction[];
usePendingCount(driverId: string): number;
useQueueNotices(): { notices: QueueNotice[]; dismiss(orderId: string): void };

// Derivado: la orden con el último cambio pendiente aplicado.
applyPendingChanges(order: Order, pending: QueuedAction[]): Order & {
  hasPendingSync: boolean;
  pendingSteps: { status: TripStatus; tappedAt: string }[]; // hora del toque, para "Today's progress"
};

// Drenado. Lo llaman los disparadores; también exportado para tests.
drainQueue(deps: { driverId: string; senders: Senders; isOnline(): boolean }): Promise<void>;

// Un sender por kind. E3 y E6 registran el suyo.
type Senders = { [K in QueuedPayload["kind"]]: (action: Extract<QueuedAction, { kind: K }>) => Promise<SendResult> };
```

## Reglas

1. **Orden.** Se manda el elemento más antiguo del conductor actual. Un
   elemento no sale si otro anterior de la misma orden sigue en la cola.
2. **De a uno.** Un solo drenado a la vez; un segundo disparo durante un
   drenado no arranca otro.
3. **Resultados** (`classifyResult`):
   - `done` (2xx): sale de la cola; se invalidan `["orders"]`.
   - `retry` (sin red, 5xx, 429, 401): queda, `attempts + 1`, espera
     `min(QUEUE_RETRY_BASE_MS * 2^attempts, QUEUE_RETRY_MAX_MS)`. Nunca se
     descarta por cantidad de intentos.
   - `rejected` (otro 4xx): el sender de `order-status` pide la orden; si
     `isAtOrAfter(real, pedido)`, cuenta como `done`. Si no, salen ese elemento
     y los siguientes de la misma orden, y se agrega un `QueueNotice`.
4. **Disparadores**: `enqueue`, `onlineManager` pasa a online, `AppState`
   pasa a `active`, el temporizador de reintento y el inicio de sesión del
   mismo conductor.
5. **Conductor.** Solo se drenan los elementos con el `driverId` de la sesión.
   El logout no borra la cola (R7).
6. **Persistencia.** Cada cambio del store se escribe en
   `offline-queue.json`. Al arrancar, la app lo lee antes de montar las
   pestañas. Un archivo ilegible no se borra: se renombra a
   `offline-queue.corrupt-<fecha>.json` y la app arranca con la cola vacía y lo
   registra en consola (nunca en silencio).

## La hora del cambio

`createdAt` es la hora del toque en el teléfono. Sirve para ordenar la cola y
para mostrar el paso en "Today's progress" mientras está pendiente (FR-023a).
`POST /orders/{id}/status` no la acepta: el back registra la hora en que
recibe el pedido. Cuando el back acepte la hora del evento (hueco 6 del plan
maestro), el sender la manda y no cambia nada más.

## Lo que E3 y E6 agregan

- Su variante de `QueuedPayload` y su sender en `Senders`.
- Los archivos (foto, firma, evidencia) en el directorio de documentos; la cola
  guarda la ruta, no los bytes.
- Su propio texto en "Pending sync" si hace falta. La marca y el contador son
  los mismos.
