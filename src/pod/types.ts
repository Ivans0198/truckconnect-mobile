import type { components } from "@/api/schema";
import type { Order } from "@/orders/types";

import type { POD_STEPS } from "./constants";

type LocationDto = components["schemas"]["LocationDto"];

export type PodStep = (typeof POD_STEPS)[number];

export type CapturedFile = {
  uri: string; // en Paths.document/pod/<driverId>/<orderId>/
  mimeType: "image/jpeg" | "image/png";
  capturedAt: string; // ISO, hora del teléfono
};

// Uno por conductor y orden (FR-009).
export type PodDraft = {
  driverId: string;
  orderId: string;
  step: PodStep;
  photo: CapturedFile | null;
  signature: CapturedFile | null;
  receiverName: string;
  receiverRole: string;
  notes: string;
  // Solo si volvió de un rechazo con la orden fuera de AT_DELIVERY (FR-028).
  expiresAt: string | null;
};

// Variante `pod` de la cola offline.
export type PodPayload = {
  kind: "pod";
  orderId: string;
  files: { photo: CapturedFile; signature: CapturedFile };
  receiver: { name: string; role: string | null };
  notes: string | null;
  location: LocationDto | null;
  // ISO, hora del toque en Submit, en un POD que pasó por la cola.
  submittedAt?: string;
  // El envío directo, antes de encolarse, llegó al back: es un POD hecho con
  // red aunque la red se caiga después.
  serverAnswered?: true;
  // ISO, esa misma hora, solo si el POD se hizo sin red: es la que se manda.
  occurredAt?: string;
  // Se llenan a medida que cada archivo sube.
  keys: { photo: string | null; signature: string | null };
};

export type PodSendResult =
  | { kind: "done"; order: Order }
  | { kind: "retry"; keys: PodPayload["keys"]; offline?: true }
  | { kind: "rejected"; status: number };

// Lo que el envío deja a la pantalla del último paso.
export type SubmitOutcome =
  | { kind: "delivered"; orderNumber: string }
  | { kind: "queued"; orderNumber: string }
  | { kind: "rejected"; message: string }
  | { kind: "not-saved"; message: string } // ni siquiera se pudo encolar
  // Un archivo que no se pudo leer del teléfono: el borrador queda.
  | { kind: "not-sent"; message: string };

// El borrador que llegó al paso 3: ya tiene la foto y la firma.
export type CompletePodDraft = PodDraft & {
  photo: CapturedFile;
  signature: CapturedFile;
};

// Lo que la tarjeta y las miniaturas del paso 3 muestran, derivado de la orden
// y del borrador.
export type PodSummary = {
  deliverySuburb: string;
  deliveryAddress: string;
  arrivedAt: string | null;
  unloadedAt: string;
  // Desde la llegada hasta la foto; sin llegada conocida, null.
  timeOnSite: string | null;
  signedByName: string;
  signedByRole: string | null;
  signedAt: string;
  // "8 pallets", "2.5 m³, 12 items": lo que lleva la orden, sin "0 pallets".
  cargo: string;
  payoutCents: number;
};
