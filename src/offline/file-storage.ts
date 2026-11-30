import { File, Paths } from "expo-file-system";
import type { StateStorage } from "zustand/middleware";

function corruptFileName(fileName: string): string {
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const base = fileName.replace(/\.json$/, "");
  return `${base}.corrupt-${stamp}.json`;
}

// Un archivo ilegible no se borra: puede tener cambios del conductor que una
// persona sí sabría rescatar. Se aparta con nombre y se deja en la consola.
async function setAside(file: File, fileName: string, reason: unknown) {
  const aside = new File(Paths.document, corruptFileName(fileName));
  await file.move(aside);
  console.error(
    `${fileName} could not be read; it was kept as ${aside.uri}`,
    reason,
  );
}

// Un `StateStorage` de Zustand que guarda en `Paths.document/<fileName>`.
export function createFileStorage(fileName: string): StateStorage {
  // Las escrituras van una detrás de otra: dos a la vez dejarían el archivo
  // con la mitad de cada una.
  let lastWrite: Promise<void> = Promise.resolve();

  return {
    getItem: async () => {
      const file = new File(Paths.document, fileName);
      if (!file.exists) return null;
      try {
        const text = await file.text();
        JSON.parse(text);
        return text;
      } catch (error) {
        try {
          await setAside(file, fileName, error);
        } catch (moveError) {
          // Sin esto la lectura falla y la app no pasaría de la splash.
          console.error(
            `The unreadable ${fileName} could not be set aside`,
            moveError,
          );
        }
        return null;
      }
    },
    setItem: (_name, value) => {
      const file = new File(Paths.document, fileName);
      // Una escritura fallida ya se informó a quien la pidió; no debe frenar
      // las que vienen detrás.
      lastWrite = lastWrite
        .catch(() => undefined)
        .then(() => file.write(value));
      return lastWrite;
    },
    removeItem: async () => {
      const file = new File(Paths.document, fileName);
      if (file.exists) file.delete();
    },
  };
}
