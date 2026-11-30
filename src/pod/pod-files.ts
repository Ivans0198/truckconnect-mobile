import { Directory, File, Paths } from "expo-file-system";

import { POD_FILES_DIRECTORY } from "./constants";
import type { CapturedFile } from "./types";

export type PodOrder = { driverId: string; orderId: string };

function folderOf({ driverId, orderId }: PodOrder): Directory {
  return new Directory(Paths.document, POD_FILES_DIRECTORY, driverId, orderId);
}

// Un error de disco dice qué ruta falló: sin ella no se sabe qué revisar.
async function withPath<T>(uri: string, action: () => Promise<T> | T) {
  try {
    return await action();
  } catch (error) {
    throw new Error(`The POD file ${uri} could not be saved or deleted`, {
      cause: error,
    });
  }
}

function ensureFolder(folder: Directory): void {
  if (!folder.exists) folder.create({ intermediates: true });
}

// La foto de la cámara llega a la caché, que el sistema puede vaciar: al tocar
// "Use photo" se mueve a la carpeta de la orden.
export async function keepPhoto(
  order: PodOrder,
  cacheUri: string,
): Promise<CapturedFile> {
  const folder = folderOf(order);
  const destination = new File(folder, "photo.jpg");
  await withPath(destination.uri, async () => {
    ensureFolder(folder);
    await new File(cacheUri).move(destination, { overwrite: true });
  });
  return {
    uri: destination.uri,
    mimeType: "image/jpeg",
    capturedAt: new Date().toISOString(),
  };
}

export async function writeSignature(
  order: PodOrder,
  base64: string,
): Promise<CapturedFile> {
  const folder = folderOf(order);
  const destination = new File(folder, "signature.png");
  await withPath(destination.uri, async () => {
    ensureFolder(folder);
    await destination.write(base64, { encoding: "base64" });
  });
  return {
    uri: destination.uri,
    mimeType: "image/png",
    capturedAt: new Date().toISOString(),
  };
}

export async function discardPodFiles(order: PodOrder): Promise<void> {
  const folder = folderOf(order);
  if (!folder.exists) return;
  await withPath(folder.uri, () => folder.delete());
}

// Lo que pesa un archivo, para rechazar una foto que el back no aceptaría.
export function fileSize(uri: string): number {
  return new File(uri).size;
}
