import { enqueue, useQueueStore } from "@/offline/queue-store";
import type { QueuedAction } from "@/offline/types";

import type { PodPayload } from "./types";

type QueuedPod = Extract<QueuedAction, { kind: "pod" }>;

// Encola el POD con sus archivos en el teléfono. Como mucho hay uno por orden
// y conductor (FR-029): si ya hay uno, es el que queda.
export function enqueuePod(
  input: Omit<PodPayload, "kind">,
  driverId: string,
): QueuedPod {
  const existing = useQueueStore
    .getState()
    .actions.find(
      (action): action is QueuedPod =>
        action.kind === "pod" &&
        action.driverId === driverId &&
        action.orderId === input.orderId,
    );
  if (existing !== undefined) return existing;
  return enqueue({ kind: "pod", ...input }, driverId) as QueuedPod;
}
