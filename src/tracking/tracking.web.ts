import type { LocationPayload } from "./fixes";

// La web no sigue la posición.
export type TrackedOrder = { id: string; orderNumber: string };

export function startTracking(_order: TrackedOrder): Promise<void> {
  return Promise.resolve();
}

export function stopTracking(): Promise<void> {
  return Promise.resolve();
}

export function isTrackingRunning(): Promise<boolean> {
  return Promise.resolve(false);
}

export function lastKnownLocation(): LocationPayload | null {
  return null;
}
