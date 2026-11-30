import { File, Paths } from "expo-file-system";
import type { StateStorage } from "zustand/middleware";

export const QUEUE_FILE_NAME = "offline-queue.json";

function corruptFileName(): string {
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  return `offline-queue.corrupt-${stamp}.json`;
}

// Un archivo ilegible no se borra: puede tener cambios del conductor que una
// persona sí sabría rescatar. Se aparta con nombre y se deja en la consola.
async function setAside(file: File, reason: unknown): Promise<void> {
  const aside = new File(Paths.document, corruptFileName());
  await file.move(aside);
  console.error(
    `The offline queue could not be read; it was kept as ${aside.uri}`,
    reason,
  );
}

// Las escrituras van una detrás de otra: dos a la vez dejarían el archivo con
// la mitad de cada una.
let lastWrite: Promise<void> = Promise.resolve();

export const queueStorage: StateStorage = {
  getItem: async () => {
    const file = new File(Paths.document, QUEUE_FILE_NAME);
    if (!file.exists) return null;
    try {
      const text = await file.text();
      JSON.parse(text);
      return text;
    } catch (error) {
      try {
        await setAside(file, error);
      } catch (moveError) {
        // Sin esto la lectura falla y la app no pasaría de la splash.
        console.error(
          "The unreadable offline queue could not be set aside",
          moveError,
        );
      }
      return null;
    }
  },
  setItem: (_name, value) => {
    const file = new File(Paths.document, QUEUE_FILE_NAME);
    lastWrite = lastWrite.then(() => file.write(value));
    return lastWrite;
  },
  removeItem: async () => {
    const file = new File(Paths.document, QUEUE_FILE_NAME);
    if (file.exists) file.delete();
  },
};
