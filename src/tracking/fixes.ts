import type { components } from "@/api/schema";

export const TRACKING_TASK = "truckconnect-location";

// Más de 5 minutos dentro de 50 m: el camión está detenido (research R8).
export const STATIONARY_AFTER_MS = 300_000;
export const STATIONARY_RADIUS_M = 50;

export type TrackingMode = "moving" | "stationary";

export const TRACKING_MODES: Record<
  TrackingMode,
  { timeInterval: number; distanceInterval: number }
> = {
  moving: { timeInterval: 15_000, distanceInterval: 50 },
  stationary: { timeInterval: 120_000, distanceInterval: 50 },
};

// Lo que usamos de una posición de expo-location.
export type Fix = {
  timestamp: number;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
  };
};

export type LocationPayload = components["schemas"]["CreateLocationDto"];

const MAX_HEADING = 360;
const DECIMALS = 100; // la API acepta como máximo 2 decimales

const round2 = (value: number): number =>
  Math.round(value * DECIMALS) / DECIMALS;
const MAX_BATTERY = 100;
const EARTH_RADIUS_M = 6_371_000;

// El sistema entrega lotes sin orden garantizado: manda la hora de captura.
export function pickLatestFix<T extends Fix>(fixes: readonly T[]): T | null {
  let latest: T | null = null;
  for (const candidate of fixes) {
    if (latest === null || candidate.timestamp > latest.timestamp) {
      latest = candidate;
    }
  }
  return latest;
}

// Sin campos `null`: el back no los acepta. Un valor que el teléfono no da
// (o da como -1) se omite.
export function toLocationPayload(
  fix: Fix,
  batteryLevel: number | null | undefined,
): LocationPayload {
  const { latitude, longitude, accuracy, speed, heading } = fix.coords;
  const payload: LocationPayload = { lat: latitude, lng: longitude };
  if (accuracy !== null) payload.accuracy = round2(accuracy);
  if (speed !== null) payload.speed = round2(Math.max(speed, 0));
  if (heading !== null && heading >= 0) {
    payload.heading = round2(Math.min(heading, MAX_HEADING));
  }
  if (
    batteryLevel !== null &&
    batteryLevel !== undefined &&
    batteryLevel >= 0
  ) {
    payload.batteryLevel = Math.min(
      Math.round(batteryLevel * MAX_BATTERY),
      MAX_BATTERY,
    );
  }
  return payload;
}

function distanceMetres(a: Fix, b: Fix): number {
  const toRad = (degrees: number): number => (degrees * Math.PI) / 180;
  const dLat = toRad(b.coords.latitude - a.coords.latitude);
  const dLng = toRad(b.coords.longitude - a.coords.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.coords.latitude)) *
      Math.cos(toRad(b.coords.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// `stationary` cuando las posiciones más recientes llevan al menos
// STATIONARY_AFTER_MS dentro de STATIONARY_RADIUS_M de la última; la primera
// que sale del radio la devuelve a `moving`.
export function trackingModeFor(
  fixes: readonly Fix[],
  now: number,
): TrackingMode {
  const sorted = [...fixes]
    .filter((fix) => fix.timestamp <= now)
    .sort((a, b) => b.timestamp - a.timestamp);
  const latest = sorted[0];
  if (latest === undefined) return "moving";
  let stayStart = latest.timestamp;
  for (const fix of sorted) {
    if (distanceMetres(latest, fix) > STATIONARY_RADIUS_M) break;
    stayStart = fix.timestamp;
  }
  return latest.timestamp - stayStart >= STATIONARY_AFTER_MS
    ? "stationary"
    : "moving";
}
