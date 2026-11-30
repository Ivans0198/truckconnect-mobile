// Doble en memoria de expo-file-system (el `File` y `Paths` que usa la cola).
// `jest.mock` lo registra desde jest.setup.ts; los tests miran `files` para
// ver lo que la app dejó "en el disco" y `resetFileSystemDouble` lo vacía.

const DOCUMENTS_URI = "file:///documents/";

export const files = new Map<string, string>();

type Part = string | { uri: string };

function uriOf(parts: Part[]): string {
  return parts
    .map((part) => (typeof part === "string" ? part : part.uri))
    .reduce((joined, part) =>
      joined.endsWith("/") ? `${joined}${part}` : `${joined}/${part}`,
    );
}

export function resetFileSystemDouble(): void {
  files.clear();
}

export function createFileSystemDouble() {
  class File {
    readonly uri: string;

    constructor(...parts: Part[]) {
      this.uri = uriOf(parts);
    }

    get exists(): boolean {
      return files.has(this.uri);
    }

    async text(): Promise<string> {
      const content = files.get(this.uri);
      if (content === undefined) throw new Error(`${this.uri} does not exist`);
      return content;
    }

    async write(content: string): Promise<void> {
      files.set(this.uri, content);
    }

    async move(destination: { uri: string }): Promise<void> {
      const content = await this.text();
      files.set(destination.uri, content);
      files.delete(this.uri);
    }

    delete(): void {
      files.delete(this.uri);
    }
  }

  return { File, Paths: { document: { uri: DOCUMENTS_URI } } };
}
