import type { LocationPermission } from "./permissions";

// La web no sigue la posición, pero Playwright y el ui-reviewer necesitan ver
// la franja y el aviso (FR-033). Un test fija el estado antes de cargar la
// página: `window.__truckconnectTracking = { following, permission }`.
export type WebTrackingOverride = {
  following?: boolean;
  permission?: LocationPermission;
  // La última posición conocida, para la fila de ubicación del POD.
  position?: { lat: number; lng: number } | null;
};

export function webTrackingOverride(): WebTrackingOverride {
  const scope = globalThis as { __truckconnectTracking?: WebTrackingOverride };
  return scope.__truckconnectTracking ?? {};
}
