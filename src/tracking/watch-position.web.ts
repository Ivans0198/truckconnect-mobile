import { webTrackingOverride } from "./web-override";
import type { PositionListener } from "./watch-position";

// La web no sigue la posición: entrega la que un test fijó (web-override.ts).
export function watchPosition(
  onPosition: PositionListener,
): Promise<() => void> {
  const { permission, position } = webTrackingOverride();
  // Como el teléfono: sin permiso no hay posición.
  const isDenied = permission === "denied" || permission === "undetermined";
  onPosition(isDenied ? null : (position ?? null));
  return Promise.resolve(() => {});
}
