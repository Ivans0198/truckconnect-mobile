import type { TripStatus } from "@/orders/lifecycle";

// Lo que cada tipo de cambio necesita para mandarse. E3 (POD) y E6
// (incidentes) suman su variante aquí, sin crear otra cola.
export type QueuedPayload = {
  kind: "order-status";
  orderId: string;
  status: TripStatus;
};

export type QueuedAction = {
  id: string; // generado en el teléfono
  driverId: string; // cuenta que hizo el cambio
  createdAt: string; // ISO, hora del toque en el teléfono
  attempts: number;
} & QueuedPayload;

// Aviso que el conductor lee cuando el back rechaza un cambio de la cola.
export type QueueNotice = {
  orderId: string;
  orderNumber: string;
  message: string;
};

// Lo que el drenador entiende de cada envío.
export type SendResult =
  | { kind: "done" }
  | { kind: "retry" }
  | { kind: "rejected"; notice: QueueNotice };

export type Sender<K extends QueuedPayload["kind"]> = (
  action: Extract<QueuedAction, { kind: K }>,
) => Promise<SendResult>;

// Un sender por kind: el tipo obliga a registrar el de cada variante nueva.
export type Senders = { [K in QueuedPayload["kind"]]: Sender<K> };

// Lo que se sabe de un envío para clasificarlo.
export type SendOutcome =
  { kind: "network-error" } | { kind: "response"; status: number };

export type ResultClass = "done" | "retry" | "rejected";
