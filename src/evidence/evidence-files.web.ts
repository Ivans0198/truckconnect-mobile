import { readFile } from "@/uploads/read-file";

import type { EvidenceFile } from "./types";

// En Expo web no hay carpeta de documentos: el archivo vive como data URI
// dentro de la cola y se va con ella.
export async function keepEvidenceFile(
  _driverId: string,
  file: EvidenceFile,
): Promise<EvidenceFile> {
  if (file.uri.startsWith("data:")) return file;
  const { body } = await readFile(file.uri);
  const uri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(body);
  });
  return { ...file, uri };
}

export function discardEvidenceFile(_uri: string): void {}
