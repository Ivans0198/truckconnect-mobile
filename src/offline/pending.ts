import type { TripStatus } from "@/orders/lifecycle";
import type { Order } from "@/orders/types";

import type { QueuedAction } from "./types";

export type PendingStep = { status: TripStatus; tappedAt: string };

export type OrderWithPending = Order & {
  hasPendingSync: boolean;
  // La hora del toque en el teléfono, para "Today's progress" (FR-023a).
  pendingSteps: PendingStep[];
};

// La orden de Query con el último cambio pendiente aplicado: lo que la
// pantalla muestra antes de que el back lo confirme. Nada del servidor se
// copia a la cola.
export function applyPendingChanges(
  order: Order,
  pending: readonly QueuedAction[],
): OrderWithPending {
  const pendingSteps = pending
    .filter(
      (action) => action.kind === "order-status" && action.orderId === order.id,
    )
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .map((action) => ({
      status: action.status,
      tappedAt: action.createdAt,
    }));
  const last = pendingSteps.at(-1);
  return {
    ...order,
    status: last === undefined ? order.status : last.status,
    hasPendingSync: pendingSteps.length > 0,
    pendingSteps,
  };
}

export function pendingCountFor(
  driverId: string,
  queue: readonly QueuedAction[],
): number {
  return queue.filter((action) => action.driverId === driverId).length;
}
