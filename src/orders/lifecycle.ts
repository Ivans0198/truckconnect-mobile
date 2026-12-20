import type { Order, OrderStatus } from "./types";

export const TRIP_STEPS = [
  "EN_ROUTE_PICKUP",
  "AT_PICKUP",
  "LOADING",
  "IN_TRANSIT",
  "AT_DELIVERY",
] as const;

export type TripStatus = (typeof TRIP_STEPS)[number];

export type StopName = "pickup" | "delivery";

export type TripStep = {
  status: OrderStatus; // ACCEPTED o un TripStatus
  label: string;
  nextAction:
    | { kind: "advance"; to: TripStatus; label: string }
    | { kind: "pod"; label: string };
  stop: StopName;
};

// La tabla de data-model.md, una fila por estado en que la orden va en curso.
const STEPS: readonly TripStep[] = [
  {
    status: "ACCEPTED",
    label: "Accepted",
    nextAction: {
      kind: "advance",
      to: "EN_ROUTE_PICKUP",
      label: "Start trip to pickup",
    },
    stop: "pickup",
  },
  {
    status: "EN_ROUTE_PICKUP",
    label: "En route to pickup",
    nextAction: {
      kind: "advance",
      to: "AT_PICKUP",
      label: "Arrived at Pickup",
    },
    stop: "pickup",
  },
  {
    status: "AT_PICKUP",
    label: "At pickup",
    nextAction: { kind: "advance", to: "LOADING", label: "Start Loading" },
    stop: "pickup",
  },
  {
    status: "LOADING",
    label: "Loading",
    nextAction: {
      kind: "advance",
      to: "IN_TRANSIT",
      label: "Depart to Delivery",
    },
    stop: "pickup",
  },
  {
    status: "IN_TRANSIT",
    label: "In transit",
    nextAction: {
      kind: "advance",
      to: "AT_DELIVERY",
      label: "Arrived at Delivery",
    },
    stop: "delivery",
  },
  {
    status: "AT_DELIVERY",
    label: "At delivery",
    nextAction: { kind: "pod", label: "Complete delivery (POD)" },
    stop: "delivery",
  },
];

// Orden del ciclo completo, para comparar "ya pasó este paso".
const LIFECYCLE_ORDER: readonly OrderStatus[] = [
  "ASSIGNED",
  "ACCEPTED",
  ...TRIP_STEPS,
  "DELIVERED",
];

// Llegó a la parada y todavía no sale de ella.
const AT_SITE_STATUSES: readonly OrderStatus[] = [
  "AT_PICKUP",
  "LOADING",
  "AT_DELIVERY",
];

export function isAtSite(status: OrderStatus): boolean {
  return AT_SITE_STATUSES.includes(status);
}

export function tripStepOf(status: OrderStatus): TripStep | null {
  return STEPS.find((step) => step.status === status) ?? null;
}

// El estado que sigue, o "POD" cuando lo que falta es la entrega.
export function nextStatusOf(status: OrderStatus): TripStatus | "POD" | null {
  const action = tripStepOf(status)?.nextAction;
  if (action === undefined) return null;
  return action.kind === "pod" ? "POD" : action.to;
}

// De ACCEPTED a AT_DELIVERY.
export function isInProgress(status: OrderStatus): boolean {
  return tripStepOf(status) !== null;
}

// Si la orden ya está en `requested` o más allá: el "paso repetido" de la cola.
export function isAtOrAfter(
  actual: OrderStatus,
  requested: OrderStatus,
): boolean {
  const actualIndex = LIFECYCLE_ORDER.indexOf(actual);
  const requestedIndex = LIFECYCLE_ORDER.indexOf(requested);
  if (actualIndex === -1 || requestedIndex === -1) return false;
  return actualIndex >= requestedIndex;
}

// Los pasos que la API solo acepta en el sitio.
export function isArrivalStatus(status: OrderStatus): boolean {
  return status === "AT_PICKUP" || status === "AT_DELIVERY";
}

// El sitio de una parada de la orden.
export function siteOf(
  order: Order,
  stop: StopName,
): { lat: number; lng: number; address: string } {
  return stop === "pickup"
    ? {
        lat: order.pickupLat,
        lng: order.pickupLng,
        address: order.pickupAddress,
      }
    : {
        lat: order.deliveryLat,
        lng: order.deliveryLng,
        address: order.deliveryAddress,
      };
}

// El estado inmediatamente anterior a `status` en el ciclo, o null.
export function previousStatusOf(status: OrderStatus): OrderStatus | null {
  const index = LIFECYCLE_ORDER.indexOf(status);
  return index > 0 ? (LIFECYCLE_ORDER[index - 1] ?? null) : null;
}
