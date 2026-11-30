import type { CapturedFile } from "./types";

export type PodOrder = { driverId: string; orderId: string };

// En Expo web no hay carpeta de documentos: las imágenes viven como data URIs
// en memoria, por orden, y se pierden al recargar la página.
const folders = new Map<string, Map<string, string>>();

function folderKey({ driverId, orderId }: PodOrder): string {
  return `${driverId}/${orderId}`;
}

function setFile(order: PodOrder, name: string, dataUri: string): void {
  const key = folderKey(order);
  folders.set(key, new Map(folders.get(key)).set(name, dataUri));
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

export async function keepPhoto(
  order: PodOrder,
  cacheUri: string,
): Promise<CapturedFile> {
  const dataUri = await toDataUri(cacheUri);
  setFile(order, "photo.jpg", dataUri);
  return {
    uri: dataUri,
    mimeType: "image/jpeg",
    capturedAt: new Date().toISOString(),
  };
}

export async function writeSignature(
  order: PodOrder,
  base64: string,
): Promise<CapturedFile> {
  const dataUri = `data:image/png;base64,${base64}`;
  setFile(order, "signature.png", dataUri);
  return {
    uri: dataUri,
    mimeType: "image/png",
    capturedAt: new Date().toISOString(),
  };
}

export async function discardPodFiles(order: PodOrder): Promise<void> {
  folders.delete(folderKey(order));
}

export async function fileSize(uri: string): Promise<number> {
  return (await (await fetch(uri)).blob()).size;
}
