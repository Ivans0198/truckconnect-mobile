import type { IncidentReport } from "./incident-files";
import type { EvidenceFile, QueuedEvidence } from "./types";

export type { IncidentReport } from "./incident-files";

// En Expo web no hay carpeta de documentos: la evidencia vive como data URIs
// en memoria, por reporte, y se pierde al recargar la página.
const folders = new Set<string>();

function folderKey({ driverId, reportId }: IncidentReport): string {
  return `${driverId}/${reportId}`;
}

async function toDataUri(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  const blob = await (await fetch(uri)).blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function copyEvidence(
  report: IncidentReport,
  files: EvidenceFile[],
): Promise<QueuedEvidence[]> {
  folders.add(folderKey(report));
  return Promise.all(
    files.map(async (file) => ({
      ...file,
      uri: await toDataUri(file.uri),
      fileKey: null,
    })),
  );
}

export async function discardIncidentFiles(
  report: IncidentReport,
): Promise<void> {
  folders.delete(folderKey(report));
}
