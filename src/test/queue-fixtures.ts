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

// Un incidente en la cola, con un archivo sin subir. El id es el del reporte.
export function queuedIncident(
  overrides: Partial<Extract<QueuedAction, { kind: "incident" }>> = {},
): Extract<QueuedAction, { kind: "incident" }> {
  counter += 1;
  return {
    id: `incident-action-${counter}`,
    driverId: DRIVER_ID,
    createdAt: new Date(Date.UTC(2026, 10, 26, 23, 30, counter)).toISOString(),
    attempts: 0,
    kind: "incident",
    orderId: null,
    body: {
      title: "Flat tyre",
      reason: "VEHICLE_BREAKDOWN",
      description: "The rear tyre blew out on the freeway.",
    },
    files: [
      {
        uri: "file:///docs/incidents/driver/report/photo.jpg",
        name: "photo.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1024,
        fileKey: null,
      },
    ],
    ...overrides,
  };
}

// Una evidencia en la cola, sin subir.
export function queuedEvidence(
  overrides: Partial<Extract<QueuedAction, { kind: "evidence" }>> = {},
): Extract<QueuedAction, { kind: "evidence" }> {
  counter += 1;
  return {
    id: `evidence-action-${counter}`,
    driverId: DRIVER_ID,
    createdAt: new Date(Date.UTC(2026, 10, 26, 22, 40, counter)).toISOString(),
    attempts: 0,
    kind: "evidence",
    orderId: "order-LOADING",
    stage: "PICKUP",
    file: {
      uri: "file:///documents/evidence/driver/e1.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
    },
    fileKey: null,
    ...overrides,
  };
}
