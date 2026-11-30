import { File, Paths } from "expo-file-system";

import type { LocationPayload } from "./fixes";

const PENDING_FILE_NAME = "pending-location.json";
const NEWEST_FILE_NAME = "newest-capture.json";

export type PendingFix = { payload: LocationPayload; capturedAt: number };

function pendingFile(): File {
  return new File(Paths.document, PENDING_FILE_NAME);
}

function newestFile(): File {
  return new File(Paths.document, NEWEST_FILE_NAME);
}

// La única posición que espera red: cada nueva reemplaza a la anterior
// (FR-028). Va a disco porque la tarea puede arrancar en un proceso nuevo.
// `capturedAt` es la hora de captura del teléfono, no la de envío.
export async function writePending(
  payload: LocationPayload,
  capturedAt: number,
): Promise<void> {
  const fix: PendingFix = { payload, capturedAt };
  await pendingFile().write(JSON.stringify(fix));
}

export async function readPending(): Promise<PendingFix | null> {
  const file = pendingFile();
  if (!file.exists) return null;
  try {
    return JSON.parse(await file.text()) as PendingFix;
  } catch {
    return null;
  }
}

export async function clearPending(): Promise<void> {
  const file = pendingFile();
  if (file.exists) file.delete();
}

// Borra la pendiente solo si no es más nueva que la que se acaba de enviar:
// otra entrega pudo guardar una posterior mientras el envío estaba en vuelo.
export async function clearPendingUpTo(capturedAt: number): Promise<void> {
  const pending = await readPending();
  if (pending !== null && pending.capturedAt > capturedAt) return;
  await clearPending();
}

// La captura más reciente que el sistema entregó. Ninguna posición más vieja
// se manda después: la oficina vería al camión saltar hacia atrás.
export async function readNewestCapture(): Promise<number | null> {
  const file = newestFile();
  if (!file.exists) return null;
  try {
    const value: unknown = JSON.parse(await file.text());
    return typeof value === "number" ? value : null;
  } catch {
    return null;
  }
}

export async function noteCapture(capturedAt: number): Promise<void> {
  const newest = await readNewestCapture();
  if (newest !== null && newest >= capturedAt) return;
  await newestFile().write(JSON.stringify(capturedAt));
}

// Al parar el seguimiento no queda nada del anterior.
export async function resetPendingState(): Promise<void> {
  await clearPending();
  const file = newestFile();
  if (file.exists) file.delete();
}
