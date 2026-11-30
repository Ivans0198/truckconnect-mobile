import type { LocationPayload } from "./fixes";
import { useTrackingState } from "./tracking-state";
import { webTrackingOverride } from "./web-override";

// La web no sigue la posición: solo refleja lo que un test fijó (ver
// web-override.ts) para que la franja se pueda renderizar.
export type TrackedOrder = { id: string; orderNumber: string };

export function startTracking(order: TrackedOrder): Promise<void> {
  if (webTrackingOverride().following === true) {
    useTrackingState.getState().setOrderNumber(order.orderNumber);
  }
  return Promise.resolve();
}

export function stopTracking(): Promise<void> {
  useTrackingState.getState().setOrderNumber(null);
  return Promise.resolve();
}

export function isTrackingRunning(): Promise<boolean> {
  return Promise.resolve(useTrackingState.getState().orderNumber !== null);
}

export function lastKnownLocation(): LocationPayload | null {
  return webTrackingOverride().position ?? null;
}
