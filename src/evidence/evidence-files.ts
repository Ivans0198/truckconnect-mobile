import { Directory, File, Paths } from "expo-file-system";

import { EVIDENCE_FILES_DIRECTORY } from "./constants";
import type { EvidenceFile, EvidenceMimeType } from "./types";

const EXTENSIONS: Record<EvidenceMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};

// Copia el archivo elegido fuera de la caché, que el sistema puede vaciar
// antes de que haya señal. Un error de disco dice qué ruta falló.
export async function keepEvidenceFile(
  driverId: string,
  file: EvidenceFile,
): Promise<EvidenceFile> {
  const folder = new Directory(
    Paths.document,
    EVIDENCE_FILES_DIRECTORY,
    driverId,
  );
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const destination = new File(folder, `${name}.${EXTENSIONS[file.mimeType]}`);
  try {
    if (!folder.exists) folder.create({ intermediates: true });
    await new File(file.uri).copy(destination);
  } catch (cause) {
    throw new Error(`The file ${destination.uri} could not be saved`, {
      cause,
    });
  }
  return { ...file, uri: destination.uri };
}

// Un archivo que no se borra no cambia nada para el conductor: se registra.
export function discardEvidenceFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.error(`The file ${uri} could not be deleted`, error);
  }
}
