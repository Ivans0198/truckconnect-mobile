import * as Location from "expo-location";

import { toLocationPayload, type LocationPayload } from "./fixes";
import { getLocationPermission } from "./permissions";

// `undetermined`: nunca se pidió el permiso; null: sin permiso o sin posición.
export type PositionReading = LocationPayload | "undetermined" | null;
export type PositionListener = (reading: PositionReading) => void;

// Una posición guardada por el sistema sirve para arrancar solo si es
// reciente: el conductor pudo haberse ido de donde se tomó.
const LAST_KNOWN_MAX_AGE_MS = 60_000;
const WATCH_INTERVAL_MS = 5_000;
// Cuánto se espera la primera lectura antes de decir que no hay posición.
export const FIRST_FIX_TIMEOUT_MS = 10_000;
// La ubicación se puede apagar sin salir de la app, y entonces no llega nada.
export const SERVICES_CHECK_MS = 5_000;

const nothingToStop = (): void => {};

// Sigue la posición con la app a la vista, sin pedir ningún permiso. No avisa
// nada hasta saber algo. Devuelve cómo dejar de mirar.
export async function watchPosition(
  onReading: PositionListener,
): Promise<() => void> {
  try {
    const permission = await getLocationPermission();
    if (permission !== "granted") {
      onReading(permission === "undetermined" ? permission : null);
      return nothingToStop;
    }
    return await followPosition(onReading);
  } catch (error) {
    console.error("The position could not be watched", error);
    onReading(null);
    return nothingToStop;
  }
}

async function followPosition(
  onReading: PositionListener,
): Promise<() => void> {
  let hasFix = false;
  const deliver = (fix: Location.LocationObject): void => {
    hasFix = true;
    onReading(toLocationPayload(fix, null));
  };
  const checkServices = async (): Promise<boolean> => {
    const isEnabled = await Location.hasServicesEnabledAsync();
    if (!isEnabled) onReading(null);
    return isEnabled;
  };

  if (await checkServices()) {
    const known = await Location.getLastKnownPositionAsync({
      maxAge: LAST_KNOWN_MAX_AGE_MS,
    });
    if (known !== null) deliver(known);
  }
  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: WATCH_INTERVAL_MS,
      distanceInterval: 0,
      // El diálogo del sistema es otra actividad: al cerrarlo la app vuelve al
      // frente, se vuelve a mirar y se abriría sin fin.
      mayShowUserSettingsDialog: false,
    },
    deliver,
  );
  const timeout = setTimeout(() => {
    if (!hasFix) onReading(null);
  }, FIRST_FIX_TIMEOUT_MS);
  const servicesCheck = setInterval(() => {
    checkServices().catch((error: unknown) => {
      console.error("The location services could not be read", error);
    });
  }, SERVICES_CHECK_MS);

  return () => {
    clearTimeout(timeout);
    clearInterval(servicesCheck);
    subscription.remove();
  };
}
