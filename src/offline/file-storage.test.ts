import { files } from "@/test/file-system-double";

import { createFileStorage } from "./file-storage";

const FILE = "file:///documents/sample.json";

describe("file storage", () => {
  it("returns null when the file does not exist yet", async () => {
    const storage = createFileStorage("sample.json");

    expect(await storage.getItem("sample")).toBeNull();
  });

  it("reads back what it wrote", async () => {
    const storage = createFileStorage("sample.json");

    await storage.setItem("sample", '{"a":1}');

    expect(files.get(FILE)).toBe('{"a":1}');
    expect(await storage.getItem("sample")).toBe('{"a":1}');
  });

  it("keeps each file name apart", async () => {
    await createFileStorage("one.json").setItem("one", '{"n":1}');
    await createFileStorage("two.json").setItem("two", '{"n":2}');

    expect(files.get("file:///documents/one.json")).toBe('{"n":1}');
    expect(files.get("file:///documents/two.json")).toBe('{"n":2}');
  });

  it("leaves the last write in the file when writes overlap", async () => {
    const storage = createFileStorage("sample.json");

    await Promise.all([
      storage.setItem("sample", '{"n":1}'),
      storage.setItem("sample", '{"n":2}'),
      storage.setItem("sample", '{"n":3}'),
    ]);

    expect(files.get(FILE)).toBe('{"n":3}');
  });

  it("sets an unreadable file aside instead of deleting it", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation();
    files.set(FILE, "{not json");
    const storage = createFileStorage("sample.json");

    const item = await storage.getItem("sample");

    expect(item).toBeNull();
    expect(files.has(FILE)).toBe(false);
    const kept = [...files.entries()].filter(([uri]) =>
      /\/sample\.corrupt-.+\.json$/.test(uri),
    );
    expect(kept).toHaveLength(1);
    expect(kept[0]?.[1]).toBe("{not json");
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("removes the file", async () => {
    const storage = createFileStorage("sample.json");
    await storage.setItem("sample", "{}");

    await storage.removeItem("sample");

    expect(files.has(FILE)).toBe(false);
  });
});
