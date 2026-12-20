// Doble en memoria de expo-file-system (el `File`, `Directory` y `Paths` que
// usan la cola y el POD). `jest.mock` lo registra desde jest.setup.ts; los
// tests miran `files` para ver lo que la app dejó "en el disco" y
// `resetFileSystemDouble` lo vacía.

const DOCUMENTS_URI = "file:///documents/";
const CACHE_URI = "file:///cache/";

export const files = new Map<string, string>();
export const directories = new Set<string>();

// Un test pone aquí una ruta para que escribir o borrar en ella falle, como
// un disco lleno o sin permiso.
export const failingUris = new Set<string>();

type Part = string | { uri: string };

function uriOf(parts: Part[]): string {
  return parts
    .map((part) => (typeof part === "string" ? part : part.uri))
    .reduce((joined, part) =>
      joined.endsWith("/") ? `${joined}${part}` : `${joined}/${part}`,
    );
}

function failIfBroken(uri: string): void {
  if (failingUris.has(uri)) throw new Error(`Disk error on ${uri}`);
}

export function resetFileSystemDouble(): void {
  files.clear();
  directories.clear();
  failingUris.clear();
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

    get size(): number {
      const content = files.get(this.uri);
      if (content === undefined) throw new Error(`${this.uri} does not exist`);
      return content.length;
    }

    async text(): Promise<string> {
      const content = files.get(this.uri);
      if (content === undefined) throw new Error(`${this.uri} does not exist`);
      return content;
    }

    async write(
      content: string,
      options?: { encoding?: "utf8" | "base64" },
    ): Promise<void> {
      failIfBroken(this.uri);
      // Lo que se guarda es el texto tal cual; el base64 lleva su marca para
      // que un test distinga una firma de un JSON.
      files.set(
        this.uri,
        options?.encoding === "base64" ? `base64:${content}` : content,
      );
    }

    async move(destination: { uri: string }): Promise<void> {
      failIfBroken(destination.uri);
      const content = await this.text();
      files.set(destination.uri, content);
      files.delete(this.uri);
    }

    // Como el módulo real, copiar es asíncrono: quien no espera la promesa no
    // ve el archivo y deja un rechazo sin atender.
    async copy(destination: { uri: string }): Promise<void> {
      await Promise.resolve();
      failIfBroken(destination.uri);
      const content = files.get(this.uri);
      if (content === undefined) throw new Error(`${this.uri} does not exist`);
      files.set(destination.uri, content);
    }

    delete(): void {
      failIfBroken(this.uri);
      files.delete(this.uri);
    }
  }

  class Directory {
    readonly uri: string;

    constructor(...parts: Part[]) {
      const joined = uriOf(parts);
      this.uri = joined.endsWith("/") ? joined : `${joined}/`;
    }

    get exists(): boolean {
      return directories.has(this.uri);
    }

    create(): void {
      failIfBroken(this.uri);
      directories.add(this.uri);
    }

    delete(): void {
      failIfBroken(this.uri);
      if (!directories.has(this.uri)) {
        throw new Error(`${this.uri} does not exist`);
      }
      for (const uri of [...directories]) {
        if (uri.startsWith(this.uri)) directories.delete(uri);
      }
      for (const uri of [...files.keys()]) {
        if (uri.startsWith(this.uri)) files.delete(uri);
      }
    }
  }

  return {
    File,
    Directory,
    Paths: { document: { uri: DOCUMENTS_URI }, cache: { uri: CACHE_URI } },
  };
}
