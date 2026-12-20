import { webTrackingOverride } from "./web-override";
import type { PositionListener } from "./watch-position";

// La web no sigue la posición: entrega la que un test fijó (web-override.ts).
export function watchPosition(
  onReading: PositionListener,
): Promise<() => void> {
  const { permission, position } = webTrackingOverride();
  // Como el teléfono: sin permiso no hay posición.
  if (permission === "undetermined") onReading(permission);
  else onReading(permission === "denied" ? null : (position ?? null));
  return Promise.resolve(() => {});
}
