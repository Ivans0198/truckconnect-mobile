import type { LocationPayload } from "@/tracking/fixes";
import { usePosition } from "@/tracking/use-position";

import { arrivalBlockedReason, arrivalCheckOf, type Site } from "./arrival";
import { ARRIVAL_RADIUS_METERS } from "./arrival-config";

export type ArrivalGate = {
  isBlocked: boolean;
  // Null mientras se lee la primera posición: aún no hay nada que decir.
  reason: string | null;
  // La posición con la que se juzga el toque.
  position: LocationPayload | null;
};

const OPEN: ArrivalGate = { isBlocked: false, reason: null, position: null };

// `site` es null cuando el paso siguiente no es una llegada.
export function useArrivalGate(site: Site | null): ArrivalGate {
  const position = usePosition(site !== null);
  if (site === null) return OPEN;
  if (position === undefined) {
    return { isBlocked: true, reason: null, position: null };
  }
  const check = arrivalCheckOf(position, site, ARRIVAL_RADIUS_METERS);
  const reason = arrivalBlockedReason(check, site);
  return { isBlocked: reason !== null, reason, position };
}
