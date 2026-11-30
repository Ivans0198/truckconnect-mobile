import type { QueuedAction } from "@/offline/types";

export const DRIVER_ID = "11111111-1111-4111-8111-111111111111";

let counter = 0;

// Una acción de la cola; `createdAt` crece con cada una para que el orden sea
// el de creación.
export function queuedStatus(
  overrides: Partial<QueuedAction> = {},
): QueuedAction {
  counter += 1;
  return {
    id: `action-${counter}`,
    driverId: DRIVER_ID,
    createdAt: new Date(Date.UTC(2026, 10, 26, 22, 15, counter)).toISOString(),
    attempts: 0,
    kind: "order-status",
    orderId: "order-1",
    status: "AT_PICKUP",
    ...overrides,
  } as QueuedAction;
}
