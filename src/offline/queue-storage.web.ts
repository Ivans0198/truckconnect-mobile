import type { StateStorage } from "zustand/middleware";

export const QUEUE_FILE_NAME = "offline-queue.json";

function corruptKey(): string {
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  return `offline-queue.corrupt-${stamp}.json`;
}

// En Expo web no hay sistema de archivos: la cola vive en localStorage. Un
// valor ilegible se aparta con nombre, igual que el archivo en el teléfono.
export const queueStorage: StateStorage = {
  getItem: async () => {
    const text = localStorage.getItem(QUEUE_FILE_NAME);
    if (text === null) return null;
    try {
      JSON.parse(text);
      return text;
    } catch (error) {
      const aside = corruptKey();
      localStorage.setItem(aside, text);
      localStorage.removeItem(QUEUE_FILE_NAME);
      console.error(
        `The offline queue could not be read; it was kept as ${aside}`,
        error,
      );
      return null;
    }
  },
  setItem: async (_name, value) => {
    localStorage.setItem(QUEUE_FILE_NAME, value);
  },
  removeItem: async () => {
    localStorage.removeItem(QUEUE_FILE_NAME);
  },
};
