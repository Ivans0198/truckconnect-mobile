import { directories, failingUris, files } from "@/test/file-system-double";

import { discardPodFiles, keepPhoto, writeSignature } from "./pod-files";

const ORDER = { driverId: "driver-1", orderId: "order-1" };
const FOLDER = "file:///documents/pod/driver-1/order-1/";
const CACHE_PHOTO = "file:///cache/Camera/photo-123.jpg";

describe("keepPhoto", () => {
  it("moves the photo from the cache into the order folder", async () => {
    files.set(CACHE_PHOTO, "jpeg-bytes");

    await keepPhoto(ORDER, CACHE_PHOTO);

    expect(files.has(CACHE_PHOTO)).toBe(false);
    expect(files.get(`${FOLDER}photo.jpg`)).toBe("jpeg-bytes");
  });

  it("returns the kept file with its type and the phone time", async () => {
    files.set(CACHE_PHOTO, "jpeg-bytes");
    const before = Date.now();

    const photo = await keepPhoto(ORDER, CACHE_PHOTO);

    expect(photo).toMatchObject({
      uri: `${FOLDER}photo.jpg`,
      mimeType: "image/jpeg",
    });
    expect(Date.parse(photo.capturedAt)).toBeGreaterThanOrEqual(before);
  });

  it("names the path when the disk fails", async () => {
    files.set(CACHE_PHOTO, "jpeg-bytes");
    failingUris.add(`${FOLDER}photo.jpg`);

    await expect(keepPhoto(ORDER, CACHE_PHOTO)).rejects.toThrow(
      `${FOLDER}photo.jpg`,
    );
  });
});

describe("writeSignature", () => {
  it("writes signature.png from base64 into the order folder", async () => {
    const signature = await writeSignature(ORDER, "iVBORw0KGgo=");

    expect(files.get(`${FOLDER}signature.png`)).toBe("base64:iVBORw0KGgo=");
    expect(signature).toMatchObject({
      uri: `${FOLDER}signature.png`,
      mimeType: "image/png",
    });
    expect(Number.isNaN(Date.parse(signature.capturedAt))).toBe(false);
  });

  it("names the path when the disk fails", async () => {
    failingUris.add(`${FOLDER}signature.png`);

    await expect(writeSignature(ORDER, "iVBORw0KGgo=")).rejects.toThrow(
      `${FOLDER}signature.png`,
    );
  });
});

describe("discardPodFiles", () => {
  it("deletes the order folder with its files", async () => {
    files.set(CACHE_PHOTO, "jpeg-bytes");
    await keepPhoto(ORDER, CACHE_PHOTO);
    await writeSignature(ORDER, "iVBORw0KGgo=");

    await discardPodFiles(ORDER);

    expect(directories.has(FOLDER)).toBe(false);
    expect([...files.keys()].filter((uri) => uri.startsWith(FOLDER))).toEqual(
      [],
    );
  });

  it("leaves the other orders alone", async () => {
    await writeSignature({ ...ORDER, orderId: "order-2" }, "AAAA");
    await writeSignature(ORDER, "BBBB");

    await discardPodFiles(ORDER);

    expect(
      files.has("file:///documents/pod/driver-1/order-2/signature.png"),
    ).toBe(true);
  });

  it("does not fail when the folder does not exist", async () => {
    await expect(discardPodFiles(ORDER)).resolves.toBeUndefined();
  });

  it("names the path when the disk fails", async () => {
    await writeSignature(ORDER, "AAAA");
    failingUris.add(FOLDER);

    await expect(discardPodFiles(ORDER)).rejects.toThrow(FOLDER);
  });
});
