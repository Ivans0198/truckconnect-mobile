import type { EvidencePayload } from "@/evidence/types";
import type { IncidentBody, EvidenceMimeType } from "@/incidents/types";
import type { TripStatus } from "@/orders/lifecycle";
import type { Order } from "@/orders/types";
import type { PodPayload } from "@/pod/types";
import type { LocationPayload } from "@/tracking/fixes";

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
      // ISO, hora del toque. Solo en un cambio hecho sin red.
      occurredAt?: string;
      // Solo en una llegada: dónde estaba el teléfono al tocar.
      location?: LocationPayload;
    }
  | PodPayload
  | EvidencePayload
  | IncidentPayload;

export type QueuedAction = {
  id: string; // generado en el teléfono
  driverId: string; // cuenta que hizo el cambio
  createdAt: string; // ISO, hora del toque en el teléfono
  attempts: number;
  // El último intento no salió por falta de red.
  networkFailed?: boolean;
} & QueuedPayload;

// Aviso que el conductor lee cuando el back rechaza un cambio de la cola.
export type QueueNotice =
  | {
      subject: "order";
      orderId: string;
      orderNumber: string;
      message: string;
      // Solo en un aviso de archivos: de qué conductor es. Se guarda en disco
      // y se lee también en Home, porque la orden puede ya estar entregada.
      filesDriverId?: string;
    }
  | { subject: "incident"; draftId: string; message: string };

// Un aviso reemplaza al de su misma clave.
export function noticeKeyOf(notice: QueueNotice): string {
  if (notice.subject === "incident") return `incident:${notice.draftId}`;
  // Un aviso de archivos no lo pisa uno de la orden.
  return notice.filesDriverId === undefined
    ? `order:${notice.orderId}`
    : `files:${notice.orderId}`;
}

// Lo que el drenador entiende de cada envío.
export type SendResult =
  | { kind: "done" }
  // `offline`: la petición no salió; sin él, el back respondió "ahora no".
  | { kind: "retry"; offline?: true }
  // `order` es la orden real que el sender leyó, si la pudo leer. `message` es
  // lo que dijo el back, para quien recupera el cambio como borrador.
  | {
      kind: "rejected";
      notice: QueueNotice;
      order: Order | null;
      message?: string;
      // Solo sale de la cola este cambio, no lo que va detrás en su carril.
      onlyThis?: true;
    };

export type Sender<K extends QueuedPayload["kind"]> = (
  action: Extract<QueuedAction, { kind: K }>,
) => Promise<SendResult>;

// Un sender por kind: el tipo obliga a registrar el de cada variante nueva.
export type Senders = { [K in QueuedPayload["kind"]]: Sender<K> };

// Lo que se sabe de un envío para clasificarlo.
export type SendOutcome =
  { kind: "network-error" } | { kind: "response"; status: number };

export type ResultClass = "done" | "retry" | "rejected";
