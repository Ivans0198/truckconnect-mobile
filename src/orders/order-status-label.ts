import { labelFor } from "@/format/enum-label";

import type { OrderStatus } from "./types";

// Lo que se dice de un estado que el contrato no declara (C-1): el back puede
// mandar uno nuevo antes que la app.
export const NEUTRAL_STATUS_LABEL = "Status unknown";

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  CREATED: "Created",
  ASSIGNED: "Assigned",
  ACCEPTED: "Accepted",
  EN_ROUTE_PICKUP: "En route to pickup",
  AT_PICKUP: "At pickup",
  LOADING: "Loading",
  IN_TRANSIT: "In transit",
  AT_DELIVERY: "At delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  DISPUTED: "Disputed",
};

export function isKnownStatus(status: string): status is OrderStatus {
  return Object.hasOwn(ORDER_STATUS_LABELS, status);
}

export function statusLabelOf(status: string): string {
  return labelFor(ORDER_STATUS_LABELS, status, NEUTRAL_STATUS_LABEL);
}
