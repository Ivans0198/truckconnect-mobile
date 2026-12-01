import { directories, failingUris, files } from "@/test/file-system-double";

import { copyEvidence, discardIncidentFiles } from "./incident-files";
import type { EvidenceFile } from "./types";

const REPORT = { driverId: "driver-1", reportId: "report-1" };
const FOLDER = "file:///documents/incidents/driver-1/report-1/";

function picked(uri: string, mimeType: EvidenceFile["mimeType"]): EvidenceFile {
  files.set(uri, `bytes-of-${uri}`);
  return { uri, name: "original-name", mimeType, sizeBytes: 12 };
}

describe("copyEvidence", () => {
  it("copies each file into the report folder numbered, with its extension", async () => {
    const photo = picked("file:///cache/a.jpg", "image/jpeg");
    const pdf = picked("file:///cache/b.pdf", "application/pdf");

    await copyEvidence(REPORT, [photo, pdf]);

    expect(files.get(`${FOLDER}1.jpg`)).toBe("bytes-of-file:///cache/a.jpg");
    expect(files.get(`${FOLDER}2.pdf`)).toBe("bytes-of-file:///cache/b.pdf");
  });

  it("returns the copies with no file key and the rest of the data", async () => {
    const png = picked("file:///cache/c.png", "image/png");

    const copies = await copyEvidence(REPORT, [png]);

    expect(copies).toEqual([
      {
        uri: `${FOLDER}1.png`,
        name: "original-name",
        mimeType: "image/png",
        sizeBytes: 12,
        fileKey: null,
      },
    ]);
  });

  it("leaves the original file where it was", async () => {
    const webp = picked("file:///cache/d.webp", "image/webp");

    await copyEvidence(REPORT, [webp]);

    expect(files.has("file:///cache/d.webp")).toBe(true);
    expect(files.has(`${FOLDER}1.webp`)).toBe(true);
  });

  it("names the path when the disk fails", async () => {
    const photo = picked("file:///cache/a.jpg", "image/jpeg");
    failingUris.add(`${FOLDER}1.jpg`);

    await expect(copyEvidence(REPORT, [photo])).rejects.toThrow(
      `${FOLDER}1.jpg`,
    );
  });
});

describe("discardIncidentFiles", () => {
  it("deletes the report folder with its files", async () => {
    await copyEvidence(REPORT, [picked("file:///cache/a.jpg", "image/jpeg")]);

    await discardIncidentFiles(REPORT);

    expect(directories.has(FOLDER)).toBe(false);
    expect(files.has(`${FOLDER}1.jpg`)).toBe(false);
  });

  it("does not fail when the folder does not exist", async () => {
    await expect(discardIncidentFiles(REPORT)).resolves.toBeUndefined();
  });

  it("leaves the other reports alone", async () => {
    const other = { ...REPORT, reportId: "report-2" };
    await copyEvidence(other, [picked("file:///cache/a.jpg", "image/jpeg")]);
    await copyEvidence(REPORT, [picked("file:///cache/b.jpg", "image/jpeg")]);

    await discardIncidentFiles(REPORT);

    expect(
      files.has("file:///documents/incidents/driver-1/report-2/1.jpg"),
    ).toBe(true);
  });

  it("names the path when the disk fails", async () => {
    await copyEvidence(REPORT, [picked("file:///cache/a.jpg", "image/jpeg")]);
    failingUris.add(FOLDER);

    await expect(discardIncidentFiles(REPORT)).rejects.toThrow(FOLDER);
  });
});
