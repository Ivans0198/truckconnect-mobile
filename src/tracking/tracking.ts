import * as Location from "expo-location";
import * as Network from "expo-network";

import { colors } from "@/theme/tokens";

import {
  STATIONARY_AFTER_MS,
  TRACKING_MODES,
  TRACKING_TASK,
  trackingModeFor,
  type Fix,
  type LocationPayload,
  type TrackingMode,
} from "./fixes";
import {
  clearPendingUpTo,
  readNewestCapture,
  readPending,
  resetPendingState,
} from "./pending-fix";
import { sendLocation } from "./send-location";
import { useTrackingState } from "./tracking-state";

export type TrackedOrder = { id: string; orderNumber: string };

// Lo que sabe este proceso del seguimiento en marcha. La tarea puede correr en
// un proceso nuevo sin nada de esto: entonces solo manda y guarda la pendiente.
let session: TrackedOrder | null = null;
let mode: TrackingMode = "moving";
let recentFixes: Fix[] = [];
let lastKnown: LocationPayload | null = null;
let networkListener: { remove: () => void } | null = null;

function optionsFor(order: TrackedOrder, next: TrackingMode) {
  return {
    accuracy: Location.Accuracy.Balanced,
    ...TRACKING_MODES[next],
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "TruckConnect tracking",
      notificationBody: `Order ${order.orderNumber}`,
      notificationColor: colors.primary,
    },
  };
}

export async function isTrackingRunning(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(TRACKING_TASK);
}

async function flushPending(): Promise<void> {
  const pending = await readPending();
  if (pending === null || !(await isTrackingRunning())) return;
  const newest = await readNewestCapture();
  if (newest === null || pending.capturedAt >= newest) {
    const result = await sendLocation(pending.payload);
    if (result === "retry") return;
  }
  await clearPendingUpTo(pending.capturedAt);
}

function listenForNetwork(): void {
  networkListener?.remove();
  networkListener = Network.addNetworkStateListener((next) => {
    if (next.isConnected && next.isInternetReachable !== false) {
      void flushPending();
    }
  });
}

// Empieza el seguimiento de la orden. Sin permiso de segundo plano no hace
// nada, y un fallo del sistema se registra: aceptar la orden no depende de esto.
export async function startTracking(order: TrackedOrder): Promise<void> {
  try {
    const { status } = await Location.getBackgroundPermissionsAsync();
    if (status !== "granted") return;
    mode = "moving";
    recentFixes = [];
    await Location.startLocationUpdatesAsync(
      TRACKING_TASK,
      optionsFor(order, mode),
    );
  } catch (error) {
    console.error("Location tracking could not start", error);
    return;
  }
  session = order;
  useTrackingState.getState().setOrderNumber(order.orderNumber);
  listenForNetwork();
}

export async function stopTracking(): Promise<void> {
  session = null;
  recentFixes = [];
  lastKnown = null;
  mode = "moving";
  networkListener?.remove();
  networkListener = null;
  useTrackingState.getState().setOrderNumber(null);
  try {
    if (await isTrackingRunning()) {
      await Location.stopLocationUpdatesAsync(TRACKING_TASK);
    }
  } catch (error) {
    console.error("Location tracking could not stop", error);
  }
  try {
    await resetPendingState();
  } catch (error) {
    console.error("The pending location could not be dropped", error);
  }
}

export function lastKnownLocation(): LocationPayload | null {
  return lastKnown;
}

// La tarea avisa de cada entrega: se recuerda la última posición y, si el
// camión pasó a estar detenido (o dejó de estarlo), se reinician las
// actualizaciones con las opciones del modo nuevo (FR-029).
export async function noteDelivery(
  fixes: readonly Fix[],
  latest: { fix: Fix; payload: LocationPayload },
): Promise<void> {
  lastKnown = latest.payload;
  if (session === null) return;
  const keepFrom = latest.fix.timestamp - 2 * STATIONARY_AFTER_MS;
  recentFixes = [...recentFixes, ...fixes].filter(
    (fix) => fix.timestamp >= keepFrom,
  );
  const next = trackingModeFor(recentFixes, latest.fix.timestamp);
  if (next === mode) return;
  const order = session;
  mode = next;
  try {
    await Location.stopLocationUpdatesAsync(TRACKING_TASK);
    await Location.startLocationUpdatesAsync(
      TRACKING_TASK,
      optionsFor(order, next),
    );
  } catch (error) {
    console.error("Location tracking could not change its mode", error);
  }
}
