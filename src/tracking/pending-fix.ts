import { File, Paths } from "expo-file-system";

import type { LocationPayload } from "./fixes";

const PENDING_FILE_NAME = "pending-location.json";

function pendingFile(): File {
  return new File(Paths.document, PENDING_FILE_NAME);
}

// La única posición que espera red: cada nueva reemplaza a la anterior
// (FR-028). Va a disco porque la tarea puede arrancar en un proceso nuevo.
export async function writePending(payload: LocationPayload): Promise<void> {
  await pendingFile().write(JSON.stringify(payload));
}

export async function readPending(): Promise<LocationPayload | null> {
  const file = pendingFile();
  if (!file.exists) return null;
  try {
    return JSON.parse(await file.text()) as LocationPayload;
  } catch {
    return null;
  }
}

export async function clearPending(): Promise<void> {
  const file = pendingFile();
  if (file.exists) file.delete();
}
