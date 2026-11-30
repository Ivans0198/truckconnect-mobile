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
  // Se llenan a medida que cada archivo sube.
  keys: { photo: string | null; signature: string | null };
};

export type PodSendResult =
  | { kind: "done"; order: Order }
  | { kind: "retry"; keys: PodPayload["keys"] }
  | { kind: "rejected"; status: number };

// Lo que el envío deja a la pantalla del último paso.
export type SubmitOutcome =
  | { kind: "delivered"; orderNumber: string }
  | { kind: "queued"; orderNumber: string }
  | { kind: "rejected"; message: string }
  | { kind: "not-saved"; message: string }; // ni siquiera se pudo encolar
