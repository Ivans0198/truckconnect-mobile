import * as Location from "expo-location";

import { toLocationPayload, type LocationPayload } from "./fixes";
import { getLocationPermission } from "./permissions";

export type PositionListener = (position: LocationPayload | null) => void;

// Una posición guardada por el sistema sirve para arrancar solo si es
// reciente: el conductor pudo haberse ido de donde se tomó.
const LAST_KNOWN_MAX_AGE_MS = 60_000;
const WATCH_INTERVAL_MS = 5_000;

// Sigue la posición con la app a la vista, sin pedir ningún permiso. Avisa
// `null` sin permiso o sin posición. Devuelve cómo dejar de mirar.
export async function watchPosition(
  onPosition: PositionListener,
): Promise<() => void> {
  try {
    if ((await getLocationPermission()) !== "granted") {
      onPosition(null);
      return () => {};
    }
    const known = await Location.getLastKnownPositionAsync({
      maxAge: LAST_KNOWN_MAX_AGE_MS,
    });
    onPosition(known === null ? null : toLocationPayload(known, null));
    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: WATCH_INTERVAL_MS,
        distanceInterval: 0,
      },
      (fix) => onPosition(toLocationPayload(fix, null)),
    );
    return () => subscription.remove();
  } catch (error) {
    // Con la ubicación del teléfono apagada el sistema rechaza el pedido.
    console.error("The position could not be watched", error);
    onPosition(null);
    return () => {};
  }
}
