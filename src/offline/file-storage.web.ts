import type { StateStorage } from "zustand/middleware";

function corruptKey(fileName: string): string {
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const base = fileName.replace(/\.json$/, "");
  return `${base}.corrupt-${stamp}.json`;
}

// En Expo web no hay sistema de archivos: el valor vive en localStorage. Uno
// ilegible se aparta con nombre, igual que el archivo en el teléfono.
export function createFileStorage(fileName: string): StateStorage {
  return {
    getItem: async () => {
      const text = localStorage.getItem(fileName);
      if (text === null) return null;
      try {
        JSON.parse(text);
        return text;
      } catch (error) {
        const aside = corruptKey(fileName);
        localStorage.setItem(aside, text);
        localStorage.removeItem(fileName);
        console.error(
          `${fileName} could not be read; it was kept as ${aside}`,
          error,
        );
        return null;
      }
    },
    setItem: async (_name, value) => {
      localStorage.setItem(fileName, value);
    },
    removeItem: async () => {
      localStorage.removeItem(fileName);
    },
  };
}
