import type { QueuedAction } from "@/offline/types";

import { podPhotoFile, podSignatureFile } from "./order-fixtures";

export const DRIVER_ID = "11111111-1111-4111-8111-111111111111";

let counter = 0;

// Una acción de la cola; `createdAt` crece con cada una para que el orden sea
// el de creación.
export function queuedStatus(
  overrides: Partial<Extract<QueuedAction, { kind: "order-status" }>> = {},
): Extract<QueuedAction, { kind: "order-status" }> {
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
  };
}

// Un POD en la cola, con los dos archivos sin subir.
export function queuedPod(
  overrides: Partial<Extract<QueuedAction, { kind: "pod" }>> = {},
): Extract<QueuedAction, { kind: "pod" }> {
  counter += 1;
  return {
    id: `pod-action-${counter}`,
    driverId: DRIVER_ID,
    createdAt: new Date(Date.UTC(2026, 10, 26, 23, 0, counter)).toISOString(),
    attempts: 0,
    kind: "pod",
    orderId: "order-AT_DELIVERY",
    files: { photo: podPhotoFile, signature: podSignatureFile },
    receiver: { name: "Pat Receiving", role: "Dock manager" },
    notes: null,
    location: null,
    keys: { photo: null, signature: null },
    ...overrides,
  };
}
