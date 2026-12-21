import type { LocationPayload } from "@/tracking/fixes";
import { requestLocationPermissions } from "@/tracking/permissions";
import { usePosition } from "@/tracking/use-position";

import { arrivalBlockedReason, arrivalCheckOf, type Site } from "./arrival";
import { ARRIVAL_RADIUS_METERS } from "./arrival-config";
import { useSkipLocationCheck } from "./skip-location-check";

export type ArrivalGate = {
  isBlocked: boolean;
  // Null mientras se lee la primera posición: aún no hay nada que decir.
  reason: string | null;
  // La posición con la que se juzga el toque.
  position: LocationPayload | null;
  // Nunca se pidió el permiso: hay que explicarlo y pedirlo aquí.
  needsPermission: boolean;
  askPermission: () => void;
};

// `site` es null cuando el paso siguiente no es una llegada.
export function useArrivalGate(site: Site | null): ArrivalGate {
  const skipLocationCheck = useSkipLocationCheck();
  const { reading, refresh } = usePosition(site !== null);
  const askPermission = (): void => {
    void requestLocationPermissions().then(refresh);
  };
  const position = reading === "undetermined" ? null : (reading ?? null);
  const gate = {
    position,
    needsPermission: reading === "undetermined",
    askPermission,
  };
  if (site === null || skipLocationCheck)
    return { ...gate, isBlocked: false, reason: null };
  if (reading === undefined) {
    return { ...gate, isBlocked: true, reason: null };
  }
  const check = arrivalCheckOf(position, site, ARRIVAL_RADIUS_METERS);
  const reason = arrivalBlockedReason(check, site);
  return { ...gate, isBlocked: reason !== null, reason };
}
