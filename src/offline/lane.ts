import type { QueuedAction } from "./types";

// El carril de un elemento: lo que no puede salir antes que otro anterior ni
// arrastrar a otro al rechazarse. Un cambio de la orden comparte el de su
// orden; un incidente tiene el suyo, tenga orden o no (research R1).
export function laneOf(action: QueuedAction): string {
  return action.kind === "incident" ? `incident:${action.id}` : action.orderId;
}
