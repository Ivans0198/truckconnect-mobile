import type { TripStatus } from "@/orders/lifecycle";
import type { Order } from "@/orders/types";

import type { QueuedAction } from "./types";

export type PendingStep = { status: TripStatus; tappedAt: string };

export type OrderWithPending = Order & {
  hasPendingSync: boolean;
  // La hora del toque en el teléfono, para "Today's progress" (FR-023a).
  pendingSteps: PendingStep[];
  // Con un POD en la cola: la entrega que el back todavía no registró.
  pendingDelivery: { tappedAt: string } | null;
};

// La orden de Query con el último cambio pendiente aplicado: lo que la
// pantalla muestra antes de que el back lo confirme. Nada del servidor se
// copia a la cola. Un POD en la cola deja la orden en DELIVERED.
export function applyPendingChanges(
  order: Order,
  pending: readonly QueuedAction[],
): OrderWithPending {
  // Un incidente con esta orden no es un cambio de ella (contracts, regla 2).
  const own = pending.filter(
    (action) => action.kind !== "incident" && action.orderId === order.id,
  );
  const pendingSteps = own
    .flatMap((action) =>
      action.kind === "order-status"
        ? [{ status: action.status, tappedAt: action.createdAt }]
        : [],
    )
    .sort((a, b) => Date.parse(a.tappedAt) - Date.parse(b.tappedAt));
  const pod = own.find((action) => action.kind === "pod");
  const last = pendingSteps.at(-1);
  const pendingDelivery =
    pod === undefined ? null : { tappedAt: pod.createdAt };
  const status: Order["status"] =
    pendingDelivery !== null
      ? "DELIVERED"
      : last === undefined
        ? order.status
        : last.status;
  return {
    ...order,
    status,
    hasPendingSync:
      pendingSteps.length > 0 ||
      pendingDelivery !== null ||
      own.some((action) => action.kind === "evidence"),
    pendingSteps,
    pendingDelivery,
  };
}

export function pendingCountFor(
  driverId: string,
  queue: readonly QueuedAction[],
): number {
  return queue.filter((action) => action.driverId === driverId).length;
}
