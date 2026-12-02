import { Directory, File, Paths } from "expo-file-system";

import { INCIDENT_FILES_DIRECTORY } from "./constants";
import type { EvidenceFile, EvidenceMimeType, QueuedEvidence } from "./types";

export type IncidentReport = { driverId: string; reportId: string };

const EXTENSIONS: Record<EvidenceMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function folderOf({ driverId, reportId }: IncidentReport): Directory {
  return new Directory(
    Paths.document,
    INCIDENT_FILES_DIRECTORY,
    driverId,
    reportId,
  );
}

// Un error de disco dice qué ruta falló: sin ella no se sabe qué revisar.
async function withPath<T>(uri: string, action: () => Promise<T> | T) {
  try {
    return await action();
  } catch (error) {
    throw new Error(`The incident file ${uri} could not be saved or deleted`, {
      cause: error,
    });
  }
}

// Copia la evidencia a la carpeta del reporte, fuera de la caché que el
// sistema puede vaciar (research R5). Los originales no se tocan. Un archivo
// que ya está en la carpeta (un borrador rechazado que se reenvía) se queda
// donde está, y los nuevos toman un nombre que no pisa a ninguno.
export async function copyEvidence(
  report: IncidentReport,
  files: EvidenceFile[],
): Promise<QueuedEvidence[]> {
  const folder = folderOf(report);
  const isKept = (file: EvidenceFile): boolean =>
    file.uri.startsWith(folder.uri);
  const taken = new Set(
    files
      .filter(isKept)
      .map((file) => file.uri.slice(folder.uri.length).split(".")[0]),
  );
  let counter = 0;
  const nextBaseName = (): string => {
    do counter += 1;
    while (taken.has(String(counter)));
    taken.add(String(counter));
    return String(counter);
  };
  const copies: QueuedEvidence[] = [];
  for (const file of files) {
    if (isKept(file)) {
      copies.push({ ...file, fileKey: null });
      continue;
    }
    const destination = new File(
      folder,
      `${nextBaseName()}.${EXTENSIONS[file.mimeType]}`,
    );
    await withPath(destination.uri, async () => {
      if (!folder.exists) folder.create({ intermediates: true });
      await new File(file.uri).copy(destination);
    });
    copies.push({ ...file, uri: destination.uri, fileKey: null });
  }
  return copies;
}

export async function discardIncidentFiles(
  report: IncidentReport,
): Promise<void> {
  const folder = folderOf(report);
  if (!folder.exists) return;
  await withPath(folder.uri, () => folder.delete());
}
