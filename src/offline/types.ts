import type { IncidentBody, EvidenceMimeType } from "@/incidents/types";
import type { TripStatus } from "@/orders/lifecycle";
import type { Order } from "@/orders/types";
import type { PodPayload } from "@/pod/types";

// Un archivo de evidencia ya copiado a la carpeta del reporte.
export type QueuedEvidence = {
  uri: string;
  name: string;
  mimeType: EvidenceMimeType;
  sizeBytes: number;
  fileKey: string | null; // se llena con `patch` apenas sube
};

// El id de la acción es el reportId de la carpeta de archivos. `orderId` es
// solo una referencia: no define el carril ni es un cambio de la orden.
export type IncidentPayload = {
  kind: "incident";
  orderId: string | null;
  body: Omit<IncidentBody, "evidence">;
  files: QueuedEvidence[];
};

// Lo que cada tipo de cambio necesita para mandarse. E3 (POD) sumó la suya;
// E6 (incidentes) suma la suya aquí, sin crear otra cola.
export type QueuedPayload =
  | {
      kind: "order-status";
      orderId: string;
      status: TripStatus;
    }
  | PodPayload
  | IncidentPayload;

export type QueuedAction = {
  id: string; // generado en el teléfono
  driverId: string; // cuenta que hizo el cambio
  createdAt: string; // ISO, hora del toque en el teléfono
  attempts: number;
} & QueuedPayload;

// Aviso que el conductor lee cuando el back rechaza un cambio de la cola.
export type QueueNotice =
  | { subject: "order"; orderId: string; orderNumber: string; message: string }
  | { subject: "incident"; draftId: string; message: string };

// Un aviso reemplaza al de su misma clave.
export function noticeKeyOf(notice: QueueNotice): string {
  return notice.subject === "order"
    ? `order:${notice.orderId}`
    : `incident:${notice.draftId}`;
}

// Lo que el drenador entiende de cada envío.
export type SendResult =
  | { kind: "done" }
  | { kind: "retry" }
  // `order` es la orden real que el sender leyó, si la pudo leer.
  | { kind: "rejected"; notice: QueueNotice; order: Order | null };

export type Sender<K extends QueuedPayload["kind"]> = (
  action: Extract<QueuedAction, { kind: K }>,
) => Promise<SendResult>;

// Un sender por kind: el tipo obliga a registrar el de cada variante nueva.
// El de `incident` es opcional hasta que setup-4 lo escribe; sin él, un
// incidente en la cola espera (como un reintento).
type RegisteredKind = Exclude<QueuedPayload["kind"], "incident">;
export type Senders = { [K in RegisteredKind]: Sender<K> } & {
  incident?: Sender<"incident">;
};

// Lo que se sabe de un envío para clasificarlo.
export type SendOutcome =
  { kind: "network-error" } | { kind: "response"; status: number };

export type ResultClass = "done" | "retry" | "rejected";
